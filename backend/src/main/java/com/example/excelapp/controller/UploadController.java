package com.example.excelapp.controller;

import java.util.List;
import java.util.Map;

import com.example.excelapp.dto.PersistExcelDataRequest;
import com.example.excelapp.service.persistence.MySqlPersistenceService;
import com.example.excelapp.service.ExcelParsingService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/data")
public class UploadController {

    private final ExcelParsingService excelParsingService;
    private final MySqlPersistenceService mySqlPersistenceService;

    public UploadController(ExcelParsingService excelParsingService, MySqlPersistenceService mySqlPersistenceService) {
        this.excelParsingService = excelParsingService;
        this.mySqlPersistenceService = mySqlPersistenceService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<Map<String, Object>>> upload(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(excelParsingService.parseExcelFile(file));
    }

    @PostMapping(value = "/save-to-mysql", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> saveToMySql(@RequestBody PersistExcelDataRequest request) {
        return ResponseEntity.ok(mySqlPersistenceService.saveParsedRows(request));
    }
}
