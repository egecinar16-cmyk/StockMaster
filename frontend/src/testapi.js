
import { apiRequest } from "./api";

async function testConnection() {
  try {
    const result = await apiRequest("/health");

    console.log("Backend bağlantısı başarılı:", result);
  } catch (error) {
    console.error("Backend bağlantı hatası:", error);
  }
}

testConnection();
