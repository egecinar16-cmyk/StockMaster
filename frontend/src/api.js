
const API_URL = "http://localhost:8000";

export async function apiRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers: {
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(
      "Sunucuya bağlanılamadı. Backend çalışıyor mu kontrol edin."
    );
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";

  let data = null;

  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      throw new Error("Sunucudan geçersiz JSON cevabı alındı.");
    }
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data.detail || data.message
        : data;

    throw new Error(
      message || `API hatası: ${response.status}`
    );
  }

  return data;
}
