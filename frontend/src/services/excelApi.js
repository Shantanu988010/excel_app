import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000
});

export async function uploadExcelFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post('/data/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });

  return response.data;
}

export async function saveExcelDataToMySql(fileName, rows) {
  const response = await api.post('/data/save-to-mysql', {
    fileName,
    rows
  });

  return response.data;
}
