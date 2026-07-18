package com.example.excelapp.service.persistence;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.example.excelapp.dto.PersistExcelDataRequest;
import com.example.excelapp.exception.DatabaseOperationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
public class MySqlPersistenceService {

    private static final String DEFAULT_TABLE_PREFIX = "excel_upload";
    private static final DateTimeFormatter TABLE_SUFFIX_FORMATTER = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_SSS");
    private static final Pattern DATABASE_PATTERN = Pattern.compile("^jdbc:mysql://([^/?]+)(/[^?]*)?(\\?.*)?$");

    @Value("${app.mysql.url:jdbc:mysql://localhost:3306/excel_app?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC}")
    private String jdbcUrl;

    @Value("${app.mysql.username:root}")
    private String username;

    @Value("${app.mysql.password:}")
    private String password;

    public Map<String, Object> saveParsedRows(PersistExcelDataRequest request) {
        if (request == null) {
            throw new DatabaseOperationException("The save payload is missing.");
        }

        List<Map<String, Object>> rows = request.rows();
        if (rows == null || rows.isEmpty()) {
            throw new DatabaseOperationException("There is no parsed data to save.");
        }

        List<String> headers = extractHeaders(rows);
        String safeTableName = buildUniqueTableName(request.fileName());
        String databaseName = resolveDatabaseName();

        ensureDatabaseExists(databaseName);

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password)) {
            connection.setAutoCommit(false);
            ensureTableExists(connection, safeTableName, headers);

            String insertSql = buildInsertSql(safeTableName, headers);
            try (PreparedStatement statement = connection.prepareStatement(insertSql)) {
                int insertedRows = 0;
                for (int index = 0; index < rows.size(); index++) {
                    Map<String, Object> row = rows.get(index);
                    for (int columnIndex = 0; columnIndex < headers.size(); columnIndex++) {
                        String header = headers.get(columnIndex);
                        statement.setObject(columnIndex + 1, normalizeValue(row.get(header)));
                    }
                    statement.addBatch();
                    insertedRows++;
                }

                statement.executeBatch();
                connection.commit();

                Map<String, Object> response = new LinkedHashMap<>();
                response.put("message", "Saved parsed rows to MySQL successfully.");
                response.put("table", safeTableName);
                response.put("columns", headers);
                response.put("rowsInserted", insertedRows);
                response.put("savedAt", Instant.now().toString());
                response.put("fileName", StringUtils.hasText(request.fileName()) ? request.fileName() : "uploaded-workbook");
                return response;
            } catch (Exception statementException) {
                connection.rollback();
                throw statementException;
            }
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to save the parsed rows to MySQL. Check the database connection and credentials.", exception);
        }
    }

    private void ensureDatabaseExists(String databaseName) {
        if (!StringUtils.hasText(databaseName)) {
            throw new DatabaseOperationException("Unable to determine the MySQL database name from the configured JDBC URL.");
        }

        String baseJdbcUrl = buildServerJdbcUrl();
        try (Connection connection = DriverManager.getConnection(baseJdbcUrl, username, password);
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE IF NOT EXISTS `" + databaseName + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to create or verify the MySQL database. Check permissions and connection settings.", exception);
        }
    }

    private void ensureTableExists(Connection connection, String safeTableName, List<String> headers) throws SQLException {
        String createTableSql = "CREATE TABLE IF NOT EXISTS `" + safeTableName + "` ("
                + headers.stream()
                .map(header -> "`" + escapeIdentifier(header) + "` LONGTEXT NULL")
                .collect(Collectors.joining(", "))
                + ")";

        try (Statement statement = connection.createStatement()) {
            statement.execute(createTableSql);
        }
    }

    private String buildServerJdbcUrl() {
        Matcher matcher = DATABASE_PATTERN.matcher(jdbcUrl == null ? "" : jdbcUrl.trim());
        if (!matcher.matches()) {
            throw new DatabaseOperationException("The configured MySQL JDBC URL is invalid.");
        }

        String hostPort = matcher.group(1);
        String query = matcher.group(3) == null ? "" : matcher.group(3);
        return "jdbc:mysql://" + hostPort + "/" + query;
    }

    private String resolveDatabaseName() {
        Matcher matcher = DATABASE_PATTERN.matcher(jdbcUrl == null ? "" : jdbcUrl.trim());
        if (!matcher.matches()) {
            return "";
        }

        String databaseSegment = matcher.group(2);
        if (!StringUtils.hasText(databaseSegment) || "/".equals(databaseSegment)) {
            return "";
        }

        return databaseSegment.substring(1).replaceAll("/+$", "");
    }

    private String buildInsertSql(String tableName, List<String> headers) {
        String columnList = headers.stream()
                .map(header -> "`" + escapeIdentifier(header) + "`")
                .collect(Collectors.joining(", "));
        String placeholders = headers.stream().map(header -> "?").collect(Collectors.joining(", "));
        return "INSERT INTO `" + tableName + "` (" + columnList + ") VALUES (" + placeholders + ")";
    }

    private String buildUniqueTableName(String fileName) {
        String baseName = StringUtils.hasText(fileName) ? fileName : DEFAULT_TABLE_PREFIX;
        baseName = baseName.toLowerCase()
                .replaceAll("\\.[^.]+$", "")
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("_+", "_")
                .replaceAll("^_+|_+$", "");

        if (!StringUtils.hasText(baseName)) {
            baseName = DEFAULT_TABLE_PREFIX;
        }

        String suffix = LocalDateTime.now().format(TABLE_SUFFIX_FORMATTER);
        return baseName + "_" + suffix;
    }

    private List<String> extractHeaders(List<Map<String, Object>> rows) {
        Set<String> headers = new LinkedHashSet<>();
        for (Map<String, Object> row : rows) {
            if (row == null) {
                continue;
            }

            headers.addAll(row.keySet());
        }

        if (headers.isEmpty()) {
            throw new DatabaseOperationException("The parsed Excel data does not contain any columns to save.");
        }

        return List.copyOf(headers);
    }

    private String escapeIdentifier(String identifier) {
        String cleaned = StringUtils.hasText(identifier) ? identifier.trim() : "column";
        cleaned = cleaned.replaceAll("[^A-Za-z0-9_]+", "_").replaceAll("_+", "_");
        if (!StringUtils.hasText(cleaned)) {
            cleaned = "column";
        }

        if (Character.isDigit(cleaned.charAt(0))) {
            cleaned = "c_" + cleaned;
        }

        return cleaned;
    }

    private Object normalizeValue(Object value) {
        if (value == null) {
            return null;
        }

        if (value instanceof Number || value instanceof Boolean) {
            return value.toString();
        }

        return String.valueOf(value);
    }
}