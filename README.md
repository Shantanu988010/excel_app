# Excel Upload + Interactive Charts

Production-ready starter for uploading an Excel file, parsing the first sheet, and visualizing the extracted data with interactive Recharts charts.

## Architecture
- Backend: Java 17, Spring Boot, Apache POI
- Frontend: React + Vite, Tailwind CSS, Recharts, Axios

## Backend dependency guide

### Maven (`backend/pom.xml`)
Use these Apache POI dependencies:

```xml
<dependency>
  <groupId>org.apache.poi</groupId>
  <artifactId>poi</artifactId>
</dependency>
<dependency>
  <groupId>org.apache.poi</groupId>
  <artifactId>poi-ooxml</artifactId>
</dependency>
```

`poi` covers the core HSSF/XSSF object model, while `poi-ooxml` enables modern `.xlsx` parsing and workbook creation.

### Gradle (`backend/build.gradle` alternative)
If you prefer Gradle, add:

```gradle
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-web'
    implementation 'org.apache.poi:poi:5.3.0'
    implementation 'org.apache.poi:poi-ooxml:5.3.0'
}
```

## Run locally

### Backend
```bash
cd backend
mvn spring-boot:run
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

The frontend expects the backend at `http://localhost:8080` by default.

## Save to MySQL

The results page includes a `Save to MySQL` button that stores the parsed rows in a flexible JSON-backed table.

Set these environment variables before clicking the button:

- `MYSQL_URL` - for example `jdbc:mysql://localhost:3306/excel_app?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
- `MYSQL_USERNAME` - your MySQL username
- `MYSQL_PASSWORD` - your MySQL password
- `MYSQL_TABLE_NAME` - optional, defaults to `excel_upload_rows`

The backend creates the table automatically if it does not already exist.
