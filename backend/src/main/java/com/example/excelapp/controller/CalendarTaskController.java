package com.example.excelapp.controller;

import java.util.Map;

import com.example.excelapp.dto.CalendarTaskRequest;
import com.example.excelapp.service.calendar.CalendarTaskService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/calendar/tasks")
public class CalendarTaskController {

    private final CalendarTaskService calendarTaskService;

    public CalendarTaskController(CalendarTaskService calendarTaskService) {
        this.calendarTaskService = calendarTaskService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> listTasks(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String assignedUser) {
        return ResponseEntity.ok(calendarTaskService.listTasks(search, category, priority, status, assignedUser));
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> createTask(@RequestBody CalendarTaskRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(calendarTaskService.createTask(request));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> updateTask(@PathVariable long id, @RequestBody CalendarTaskRequest request) {
        return ResponseEntity.ok(calendarTaskService.updateTask(id, request));
    }

    @DeleteMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> deleteTask(@PathVariable long id) {
        return ResponseEntity.ok(calendarTaskService.deleteTask(id));
    }
}
