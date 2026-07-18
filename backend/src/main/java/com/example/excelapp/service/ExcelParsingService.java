package com.example.excelapp.service;

import java.io.InputStream;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.example.excelapp.exception.ExcelParseException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ExcelParsingService {

    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ISO_LOCAL_DATE_TIME;
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ISO_LOCAL_DATE;

    public List<Map<String, Object>> parseExcelFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ExcelParseException("Please upload a non-empty Excel file.");
        }

        try (InputStream inputStream = file.getInputStream(); Workbook workbook = WorkbookFactory.create(inputStream)) {
            if (workbook.getNumberOfSheets() == 0) {
                throw new ExcelParseException("The uploaded workbook does not contain any sheets.");
            }

            Sheet sheet = workbook.getSheetAt(0);
            Row headerRow = sheet.getRow(sheet.getFirstRowNum());
            if (headerRow == null) {
                throw new ExcelParseException("The first sheet does not contain a header row.");
            }

            DataFormatter formatter = new DataFormatter(Locale.getDefault(), true);
            FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            List<String> headers = extractHeaders(headerRow, formatter, evaluator);
            List<Map<String, Object>> results = new ArrayList<>();

            for (int rowIndex = headerRow.getRowNum() + 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                if (row == null || isRowCompletelyBlank(row, headers.size())) {
                    continue;
                }

                Map<String, Object> rowData = new LinkedHashMap<>();
                for (int columnIndex = 0; columnIndex < headers.size(); columnIndex++) {
                    Cell cell = row.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
                    rowData.put(headers.get(columnIndex), readCellValue(cell, formatter, evaluator));
                }

                results.add(rowData);
            }

            return results;
        } catch (ExcelParseException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ExcelParseException("Failed to parse the uploaded Excel file.", ex);
        }
    }

    private List<String> extractHeaders(Row headerRow, DataFormatter formatter, FormulaEvaluator evaluator) {
        int lastCellNum = headerRow.getLastCellNum();
        if (lastCellNum < 0) {
            throw new ExcelParseException("The header row is empty.");
        }

        List<String> headers = new ArrayList<>(lastCellNum);
        Set<String> usedHeaders = new java.util.HashSet<>();

        for (int columnIndex = 0; columnIndex < lastCellNum; columnIndex++) {
            Cell cell = headerRow.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
            String header = normalizeHeader(readCellAsText(cell, formatter, evaluator), columnIndex, usedHeaders);
            headers.add(header);
            usedHeaders.add(header);
        }

        return headers;
    }

    private String normalizeHeader(String headerValue, int columnIndex, Set<String> usedHeaders) {
        String baseHeader = headerValue == null ? "" : headerValue.trim();
        if (baseHeader.isEmpty()) {
            baseHeader = "Column_" + (columnIndex + 1);
        }

        String uniqueHeader = baseHeader;
        int suffix = 2;
        while (usedHeaders.contains(uniqueHeader)) {
            uniqueHeader = baseHeader + "_" + suffix;
            suffix++;
        }

        return uniqueHeader;
    }

    private boolean isRowCompletelyBlank(Row row, int expectedColumns) {
        int columnsToCheck = Math.max(expectedColumns, row.getLastCellNum());
        if (columnsToCheck < 0) {
            return true;
        }

        for (int columnIndex = 0; columnIndex < columnsToCheck; columnIndex++) {
            Cell cell = row.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
            if (cell != null && cell.getCellType() != CellType.BLANK) {
                return false;
            }
        }

        return true;
    }

    private Object readCellValue(Cell cell, DataFormatter formatter, FormulaEvaluator evaluator) {
        if (cell == null) {
            return "";
        }

        return switch (cell.getCellType()) {
            case STRING -> cell.getStringCellValue().trim();
            case NUMERIC -> readNumericCell(cell);
            case BOOLEAN -> cell.getBooleanCellValue();
            case FORMULA -> readFormulaValue(cell, formatter, evaluator);
            case BLANK -> "";
            case ERROR -> "";
            default -> readCellAsText(cell, formatter, evaluator);
        };
    }

    private Object readFormulaValue(Cell cell, DataFormatter formatter, FormulaEvaluator evaluator) {
        CellType cachedType = cell.getCachedFormulaResultType();
        return switch (cachedType) {
            case STRING -> cell.getStringCellValue().trim();
            case NUMERIC -> readNumericCell(cell);
            case BOOLEAN -> cell.getBooleanCellValue();
            case BLANK -> "";
            case ERROR -> "";
            case FORMULA -> readCellAsText(cell, formatter, evaluator);
            default -> readCellAsText(cell, formatter, evaluator);
        };
    }

    private Object readNumericCell(Cell cell) {
        if (cell.getSheet().getWorkbook().getCreationHelper() == null) {
            return cell.getNumericCellValue();
        }

        if (org.apache.poi.ss.usermodel.DateUtil.isCellDateFormatted(cell)) {
            Date date = cell.getDateCellValue();
            if (date == null) {
                return "";
            }

            LocalDateTime localDateTime = LocalDateTime.ofInstant(date.toInstant(), ZoneId.systemDefault());
            if (localDateTime.toLocalTime().equals(java.time.LocalTime.MIDNIGHT)) {
                return DATE_FORMATTER.format(localDateTime.toLocalDate());
            }

            return DATE_TIME_FORMATTER.format(localDateTime);
        }

        double numericValue = cell.getNumericCellValue();
        long roundedValue = Math.round(numericValue);
        if (Double.compare(numericValue, (double) roundedValue) == 0) {
            return roundedValue;
        }

        return numericValue;
    }

    private String readCellAsText(Cell cell, DataFormatter formatter, FormulaEvaluator evaluator) {
        if (cell == null) {
            return "";
        }

        return formatter.formatCellValue(cell, evaluator).trim();
    }
}
