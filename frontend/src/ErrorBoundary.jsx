
import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      hasError: false,
    };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("StockMaster uygulama hatası:", error);
    console.error("Hata ayrıntıları:", info.componentStack);
  }

  handleRefresh = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            padding: "24px",
            textAlign: "center",
            fontFamily: "Inter, Arial, sans-serif",
            background: "#f8fafc",
            color: "#1e293b",
          }}
        >
          <div
            style={{
              width: "64px",
              height: "64px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "18px",
              background: "#fee2e2",
              color: "#dc2626",
              fontSize: "32px",
              marginBottom: "20px",
            }}
          >
            !
          </div>

          <h2 style={{ marginBottom: "10px" }}>
            Bir sorun oluştu
          </h2>

          <p
            style={{
              maxWidth: "420px",
              lineHeight: "1.7",
              color: "#64748b",
              marginBottom: "24px",
            }}
          >
            StockMaster çalışırken beklenmeyen bir hata oluştu.
            Sayfayı yenileyerek tekrar deneyebilirsiniz.
          </p>

          <button
            onClick={this.handleRefresh}
            style={{
              padding: "12px 24px",
              border: "none",
              borderRadius: "10px",
              background: "#2563eb",
              color: "#fff",
              fontWeight: "600",
              cursor: "pointer",
              fontSize: "14px",
            }}
          >
            Sayfayı Yenile
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
