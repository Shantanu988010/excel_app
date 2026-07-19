package com.example.excelapp.service.calendar;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.example.excelapp.dto.CalendarTaskRequest;
import com.example.excelapp.exception.DatabaseOperationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
public class CalendarTaskService {

    private static final String TABLE_NAME = "calendar_tasks";
    private static final Pattern DATABASE_PATTERN = Pattern.compile("^jdbc:mysql://([^/?]+)(/[^?]*)?(\\?.*)?$");

    @Value("${app.mysql.url:jdbc:mysql://localhost:3306/excel_app?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC}")
    private String jdbcUrl;

    @Value("${app.mysql.username:root}")
    private String username;

    @Value("${app.mysql.password:}")
    private String password;

    public Map<String, Object> listTasks(String search, String category, String priority, String status, String assignedUser) {
        ensureCalendarTable();

        StringBuilder sql = new StringBuilder("SELECT * FROM " + TABLE_NAME + " WHERE 1=1");
        List<Object> params = new ArrayList<>();

        if (StringUtils.hasText(search)) {
            sql.append(" AND (title LIKE ? OR description LIKE ? OR category LIKE ? OR assigned_user LIKE ?)");
            String searchTerm = "%" + search.trim() + "%";
            params.add(searchTerm);
            params.add(searchTerm);
            params.add(searchTerm);
            params.add(searchTerm);
        }

        appendFilter(sql, params, "category", category);
        appendFilter(sql, params, "priority", priority);
        appendFilter(sql, params, "status", status);
        appendFilter(sql, params, "assigned_user", assignedUser);
        sql.append(" ORDER BY start_datetime ASC, priority ASC, title ASC");

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password);
             PreparedStatement statement = connection.prepareStatement(sql.toString())) {
            bindParams(statement, params);
            List<Map<String, Object>> tasks = new ArrayList<>();
            try (ResultSet resultSet = statement.executeQuery()) {
                while (resultSet.next()) {
                    tasks.add(mapTask(resultSet));
                }
            }

            Map<String, Object> response = new LinkedHashMap<>();
            response.put("tasks", tasks);
            response.put("count", tasks.size());
            return response;
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to load calendar tasks from MySQL.", exception);
        }
    }

    public Map<String, Object> createTask(CalendarTaskRequest request) {
        ensureCalendarTable();
        ValidatedTask task = validateTask(request);

        String sql = "INSERT INTO " + TABLE_NAME + " (title, description, category, priority, start_datetime, end_datetime, reminder, repeat_rule, status, color, assigned_user, created_at, updated_at) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)";

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password);
             PreparedStatement statement = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            bindTask(statement, task);
            statement.executeUpdate();
            try (ResultSet keys = statement.getGeneratedKeys()) {
                if (keys.next()) {
                    return getTaskById(connection, keys.getLong(1));
                }
            }

            throw new DatabaseOperationException("Calendar task was saved but its id was not returned.");
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to create the calendar task in MySQL.", exception);
        }
    }

    public Map<String, Object> updateTask(long id, CalendarTaskRequest request) {
        ensureCalendarTable();
        ValidatedTask task = validateTask(request);

        String sql = "UPDATE " + TABLE_NAME + " SET title = ?, description = ?, category = ?, priority = ?, start_datetime = ?, end_datetime = ?, "
                + "reminder = ?, repeat_rule = ?, status = ?, color = ?, assigned_user = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?";

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password);
             PreparedStatement statement = connection.prepareStatement(sql)) {
            bindTask(statement, task);
            statement.setLong(12, id);
            int updatedRows = statement.executeUpdate();
            if (updatedRows == 0) {
                throw new DatabaseOperationException("Calendar task not found.");
            }

            return getTaskById(connection, id);
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to update the calendar task in MySQL.", exception);
        }
    }

    public Map<String, Object> deleteTask(long id) {
        ensureCalendarTable();

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password);
             PreparedStatement statement = connection.prepareStatement("DELETE FROM " + TABLE_NAME + " WHERE id = ?")) {
            statement.setLong(1, id);
            int deletedRows = statement.executeUpdate();
            if (deletedRows == 0) {
                throw new DatabaseOperationException("Calendar task not found.");
            }

            Map<String, Object> response = new LinkedHashMap<>();
            response.put("message", "Calendar task deleted successfully.");
            response.put("id", id);
            response.put("deletedAt", Instant.now().toString());
            return response;
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to delete the calendar task from MySQL.", exception);
        }
    }

    private void ensureCalendarTable() {
        ensureDatabaseExists(resolveDatabaseName());

        String sql = "CREATE TABLE IF NOT EXISTS " + TABLE_NAME + " ("
                + "id BIGINT AUTO_INCREMENT PRIMARY KEY, "
                + "title VARCHAR(255) NOT NULL, "
                + "description TEXT NULL, "
                + "category VARCHAR(100) NULL, "
                + "priority VARCHAR(30) NOT NULL, "
                + "start_datetime DATETIME NOT NULL, "
                + "end_datetime DATETIME NOT NULL, "
                + "reminder VARCHAR(100) NULL, "
                + "repeat_rule VARCHAR(100) NULL, "
                + "status VARCHAR(60) NOT NULL, "
                + "color VARCHAR(30) NOT NULL, "
                + "assigned_user VARCHAR(120) NULL, "
                + "created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, "
                + "updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, "
                + "INDEX idx_calendar_start (start_datetime), "
                + "INDEX idx_calendar_status (status), "
                + "INDEX idx_calendar_assigned_user (assigned_user)"
                + ")";

        try (Connection connection = DriverManager.getConnection(jdbcUrl, username, password);
             Statement statement = connection.createStatement()) {
            statement.execute(sql);
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to create or verify the calendar tasks table.", exception);
        }
    }

    private void ensureDatabaseExists(String databaseName) {
        if (!StringUtils.hasText(databaseName)) {
            throw new DatabaseOperationException("Unable to determine the MySQL database name from the configured JDBC URL.");
        }

        try (Connection connection = DriverManager.getConnection(buildServerJdbcUrl(), username, password);
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE IF NOT EXISTS `" + databaseName + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        } catch (SQLException exception) {
            throw new DatabaseOperationException("Unable to create or verify the MySQL database for calendar tasks.", exception);
        }
    }

    private Map<String, Object> getTaskById(Connection connection, long id) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement("SELECT * FROM " + TABLE_NAME + " WHERE id = ?")) {
            statement.setLong(1, id);
            try (ResultSet resultSet = statement.executeQuery()) {
                if (resultSet.next()) {
                    return mapTask(resultSet);
                }
            }
        }

        throw new DatabaseOperationException("Calendar task not found.");
    }

    private void appendFilter(StringBuilder sql, List<Object> params, String columnName, String value) {
        if (StringUtils.hasText(value) && !"all".equalsIgnoreCase(value.trim())) {
            sql.append(" AND ").append(columnName).append(" = ?");
            params.add(value.trim());
        }
    }

    private void bindParams(PreparedStatement statement, List<Object> params) throws SQLException {
        for (int index = 0; index < params.size(); index++) {
            statement.setObject(index + 1, params.get(index));
        }
    }

    private void bindTask(PreparedStatement statement, ValidatedTask task) throws SQLException {
        statement.setString(1, task.title());
        statement.setString(2, task.description());
        statement.setString(3, task.category());
        statement.setString(4, task.priority());
        statement.setTimestamp(5, Timestamp.valueOf(task.startDateTime()));
        statement.setTimestamp(6, Timestamp.valueOf(task.endDateTime()));
        statement.setString(7, task.reminder());
        statement.setString(8, task.repeatRule());
        statement.setString(9, task.status());
        statement.setString(10, task.color());
        statement.setString(11, task.assignedUser());
    }

    private Map<String, Object> mapTask(ResultSet resultSet) throws SQLException {
        Map<String, Object> task = new LinkedHashMap<>();
        task.put("id", resultSet.getLong("id"));
        task.put("title", resultSet.getString("title"));
        task.put("description", resultSet.getString("description"));
        task.put("category", resultSet.getString("category"));
        task.put("priority", resultSet.getString("priority"));
        task.put("startDateTime", toIsoString(resultSet.getTimestamp("start_datetime")));
        task.put("endDateTime", toIsoString(resultSet.getTimestamp("end_datetime")));
        task.put("reminder", resultSet.getString("reminder"));
        task.put("repeatRule", resultSet.getString("repeat_rule"));
        task.put("status", resultSet.getString("status"));
        task.put("color", resultSet.getString("color"));
        task.put("assignedUser", resultSet.getString("assigned_user"));
        task.put("createdAt", toIsoString(resultSet.getTimestamp("created_at")));
        task.put("updatedAt", toIsoString(resultSet.getTimestamp("updated_at")));
        return task;
    }

    private String toIsoString(Timestamp timestamp) {
        return timestamp == null ? "" : timestamp.toLocalDateTime().toString();
    }

    private ValidatedTask validateTask(CalendarTaskRequest request) {
        if (request == null) {
            throw new DatabaseOperationException("Calendar task payload is missing.");
        }

        String title = clean(request.title(), "");
        if (!StringUtils.hasText(title)) {
            throw new DatabaseOperationException("Calendar task title is required.");
        }

        LocalDateTime startDateTime = parseDateTime(request.startDateTime(), "start date and time");
        LocalDateTime endDateTime = parseDateTime(request.endDateTime(), "end date and time");
        if (!endDateTime.isAfter(startDateTime)) {
            throw new DatabaseOperationException("Calendar task end time must be after the start time.");
        }

        return new ValidatedTask(
                title,
                clean(request.description(), ""),
                clean(request.category(), "General"),
                clean(request.priority(), "Medium"),
                startDateTime,
                endDateTime,
                clean(request.reminder(), "None"),
                clean(request.repeatRule(), "None"),
                clean(request.status(), "Not Started"),
                clean(request.color(), "#0ea5e9"),
                clean(request.assignedUser(), "Unassigned")
        );
    }

    private LocalDateTime parseDateTime(String value, String label) {
        if (!StringUtils.hasText(value)) {
            throw new DatabaseOperationException("Calendar task " + label + " is required.");
        }

        try {
            return LocalDateTime.parse(value.trim());
        } catch (DateTimeParseException exception) {
            throw new DatabaseOperationException("Calendar task " + label + " must be an ISO local date-time value.", exception);
        }
    }

    private String clean(String value, String fallback) {
        return StringUtils.hasText(value) ? value.trim() : fallback;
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

    private record ValidatedTask(
            String title,
            String description,
            String category,
            String priority,
            LocalDateTime startDateTime,
            LocalDateTime endDateTime,
            String reminder,
            String repeatRule,
            String status,
            String color,
            String assignedUser
    ) {
    }
}
