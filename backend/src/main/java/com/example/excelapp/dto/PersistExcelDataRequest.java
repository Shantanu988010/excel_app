package com.example.excelapp.dto;

import java.util.List;
import java.util.Map;

public record PersistExcelDataRequest(String fileName, List<Map<String, Object>> rows) {
}