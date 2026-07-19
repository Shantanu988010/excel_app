package com.example.excelapp.dto;

public record CalendarTaskRequest(
        String title,
        String description,
        String category,
        String priority,
        String startDateTime,
        String endDateTime,
        String reminder,
        String repeatRule,
        String status,
        String color,
        String assignedUser
) {
}
