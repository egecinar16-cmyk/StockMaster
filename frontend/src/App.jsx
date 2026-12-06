
import { Fragment, useEffect, useState } from "react";
import { apiRequest } from "./api";
import "./App.css";

const API_URL = "http://localhost:8000";

const navigation = [
  {
    section: "GENEL",
    items: [
      { id: "dashboard", label: "Genel Bakış", icon: "▦" },
      { id: "analytics", label: "Analizler", icon: "◫" },
    ],
  },
  {
    section: "YÖNETİM",
    items: [
      { id: "products", label: "Ürünler", icon: "□" },
      { id: "customers", label: "Müşteriler", icon: "♙" },
      { id: "orders", label: "Siparişler", icon: "▤" },
      { id: "reports", label: "Raporlar", icon: "▥" },
    ],
  },
];

const emptyProductForm = {
  name: "",
  description: "",
  price: "",
  stock_quantity: "",
};

const emptyCustomerForm = {
  full_name: "",
  email: "",
  phone: "",
  address: "",
};

const emptyAccountForm = {
  username: "",
  password: "",
};

const emptyOrderForm = {
  customer_id: "",
  product_id: "",
  quantity: "1",
};

const orderStatuses = [
  { value: "Pending", label: "Beklemede" },
  { value: "Preparing", label: "Hazırlanıyor" },
  { value: "Packing", label: "Paketleniyor" },
  { value: "Shipped", label: "Kargoda" },
  { value: "Delivered", label: "Teslim edildi" },
  { value: "Cancelled", label: "İptal edildi" },
];

function getLocalDateKey(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");

  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState("");

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  const todayForInput = new Date().toLocaleDateString("en-CA");
  const monthStartForInput = `${todayForInput.slice(0, 7)}-01`;

  const [reportStartDate, setReportStartDate] = useState(monthStartForInput);
  const [reportEndDate, setReportEndDate] = useState(todayForInput);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState("");

  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [customerForm, setCustomerForm] = useState(emptyCustomerForm);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerFormError, setCustomerFormError] = useState("");

  const [showAccountForm, setShowAccountForm] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [accountForm, setAccountForm] = useState(emptyAccountForm);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState("");

  const [showOrderForm, setShowOrderForm] = useState(false);
  const [orderForm, setOrderForm] = useState(emptyOrderForm);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderFormError, setOrderFormError] = useState("");
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [updatingOrder, setUpdatingOrder] = useState(null);

  const [successMessage, setSuccessMessage] = useState("");

  const pageNames = {
    dashboard: "Genel Bakış",
    analytics: "Analizler",
    products: "Ürün Yönetimi",
    customers: "Müşteri Yönetimi",
    orders: "Sipariş Yönetimi",
    reports: "Raporlar",
  };

  // ---------------- OTURUM KONTROLÜ ----------------

  async function checkSession() {
    try {
      const user = await apiRequest("/auth/me");

      if (user.role !== "admin") {
        window.location.href = `${API_URL}/my-orders`;
        return;
      }

      setCurrentUser(user);

      await Promise.all([
        loadProducts(),
        loadOrders(),
        loadCustomers(),
      ]);
    } catch (error) {
      console.error("Oturum kontrolü başarısız:", error);
      window.location.href = `${API_URL}/login`;
    } finally {
      setAuthChecking(false);
    }
  }

  useEffect(() => {
    checkSession();
  }, []);

  async function handleLogout() {
    if (loggingOut) return;

    const confirmed = window.confirm(
      "StockMaster hesabından çıkış yapmak istiyor musun?"
    );

    if (!confirmed) return;

    try {
      setLoggingOut(true);

      await apiRequest("/auth/logout", {
        method: "POST",
      });

      setCurrentUser(null);
      window.location.href = `${API_URL}/login`;
    } catch (error) {
      console.error("Çıkış yapılamadı:", error);
      alert("Çıkış işlemi başarısız oldu. Lütfen tekrar dene.");
      setLoggingOut(false);
    }
  }

  const username = currentUser?.username || "Kullanıcı";
  const userInitials = username.slice(0, 2).toLocaleUpperCase("tr-TR");

  // ---------------- VERİLERİ YÜKLE ----------------

  async function loadProducts() {
    try {
      setProductsLoading(true);
      setProductsError("");

      const data = await apiRequest("/products/");
      setProducts(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Ürünler yüklenemedi:", error);
      setProductsError(error.message || "Ürünler yüklenemedi.");
    } finally {
      setProductsLoading(false);
    }
  }

  async function loadCustomers() {
    try {
      setCustomersLoading(true);
      setCustomersError("");

      const data = await apiRequest("/customers/");
      setCustomers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Müşteriler yüklenemedi:", error);
      setCustomersError(error.message || "Müşteriler yüklenemedi.");
    } finally {
      setCustomersLoading(false);
    }
  }

  async function loadOrders() {
    try {
      setOrdersLoading(true);
      setOrdersError("");

      const data = await apiRequest("/orders/");
      setOrders(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Siparişler yüklenemedi:", error);
      setOrdersError(error.message || "Siparişler yüklenemedi.");
    } finally {
      setOrdersLoading(false);
    }
  }

  function changePage(id) {
    setActivePage(id);
    setMobileMenu(false);
    setSearch("");
    setSuccessMessage("");

    if (id === "products") loadProducts();
    if (id === "customers") loadCustomers();

    if (id === "orders") {
      loadOrders();
      loadProducts();
      loadCustomers();
    }

    if (id === "analytics") {
      loadOrders();
      loadProducts();
      loadCustomers();
    }

    if (id === "reports") loadOrders();
  }

  // ---------------- MÜŞTERİ İSMİ ----------------

  function getCustomerName(customerId) {
    const customer = customers.find(
      (item) => Number(item.id) === Number(customerId)
    );

    return customer?.full_name || `Müşteri #${customerId}`;
  }

  // ---------------- ÜRÜN İŞLEMLERİ ----------------

  function openAddProductForm() {
    setEditingProduct(null);
    setProductForm(emptyProductForm);
    setFormError("");
    setSuccessMessage("");
    setShowProductForm(true);
  }

  function openEditProductForm(product) {
    setEditingProduct(product);

    setProductForm({
      name: product.name || "",
      description: product.description || "",
      price: String(product.price),
      stock_quantity: String(product.stock_quantity),
    });

    setFormError("");
    setShowProductForm(true);
  }

  function handleProductFormChange(event) {
    const { name, value } = event.target;

    setProductForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleProductSubmit(event) {
    event.preventDefault();

    setFormError("");
    setSuccessMessage("");

    if (!productForm.name.trim()) {
      setFormError("Ürün adı boş bırakılamaz.");
      return;
    }

    if (
      productForm.price === "" ||
      productForm.stock_quantity === ""
    ) {
      setFormError("Fiyat ve stok alanlarını doldurmalısın.");
      return;
    }

    if (
      Number(productForm.price) < 0 ||
      Number(productForm.stock_quantity) < 0
    ) {
      setFormError("Fiyat ve stok negatif olamaz.");
      return;
    }

    const formData = new FormData();

    formData.append("name", productForm.name.trim());
    formData.append("description", productForm.description);
    formData.append("price", productForm.price);
    formData.append("stock_quantity", productForm.stock_quantity);

    try {
      setSavingProduct(true);

      if (editingProduct) {
        await apiRequest(`/products/${editingProduct.id}`, {
          method: "PUT",
          body: formData,
        });

        setSuccessMessage("Ürün başarıyla güncellendi!");
      } else {
        await apiRequest("/products/", {
          method: "POST",
          body: formData,
        });

        setSuccessMessage("Ürün başarıyla eklendi!");
      }

      setShowProductForm(false);
      setProductForm(emptyProductForm);
      setEditingProduct(null);

      await loadProducts();
    } catch (error) {
      console.error("Ürün kaydedilemedi:", error);
      setFormError(error.message || "Ürün kaydedilemedi.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(product) {
    if (
      !window.confirm(
        `"${product.name}" ürününü silmek istiyor musun?`
      )
    ) {
      return;
    }

    try {
      await apiRequest(`/products/${product.id}`, {
        method: "DELETE",
      });

      setSuccessMessage("Ürün başarıyla silindi!");
      await loadProducts();
    } catch (error) {
      setProductsError(error.message);
    }
  }

  // ---------------- MÜŞTERİ İŞLEMLERİ ----------------

  function openAddCustomerForm() {
    setEditingCustomer(null);
    setCustomerForm(emptyCustomerForm);
    setCustomerFormError("");
    setSuccessMessage("");
    setShowCustomerForm(true);
  }

  function openEditCustomerForm(customer) {
    setEditingCustomer(customer);

    setCustomerForm({
      full_name: customer.full_name || "",
      email: customer.email || "",
      phone: customer.phone || "",
      address: customer.address || "",
    });

    setCustomerFormError("");
    setShowCustomerForm(true);
  }

  function handleCustomerFormChange(event) {
    const { name, value } = event.target;

    setCustomerForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleCustomerSubmit(event) {
    event.preventDefault();

    setCustomerFormError("");
    setSuccessMessage("");

    if (!customerForm.full_name.trim()) {
      setCustomerFormError("Müşteri adı boş bırakılamaz.");
      return;
    }

    const formData = new FormData();

    formData.append("full_name", customerForm.full_name.trim());
    formData.append("email", customerForm.email.trim());
    formData.append("phone", customerForm.phone.trim());
    formData.append("address", customerForm.address.trim());

    try {
      setSavingCustomer(true);

      if (editingCustomer) {
        await apiRequest(`/customers/${editingCustomer.id}`, {
          method: "PUT",
          body: formData,
        });

        setSuccessMessage("Müşteri başarıyla güncellendi!");
      } else {
        await apiRequest("/customers/", {
          method: "POST",
          body: formData,
        });

        setSuccessMessage("Müşteri başarıyla eklendi!");
      }

      setShowCustomerForm(false);
      setCustomerForm(emptyCustomerForm);
      setEditingCustomer(null);

      await loadCustomers();
    } catch (error) {
      setCustomerFormError(error.message || "Müşteri kaydedilemedi.");
    } finally {
      setSavingCustomer(false);
    }
  }

  async function handleDeleteCustomer(customer) {
    if (
      !window.confirm(
        `"${customer.full_name}" müşterisini silmek istiyor musun?`
      )
    ) {
      return;
    }

    try {
      await apiRequest(`/customers/${customer.id}`, {
        method: "DELETE",
      });

      setSuccessMessage("Müşteri başarıyla silindi!");
      await loadCustomers();
    } catch (error) {
      setCustomersError(error.message);
    }
  }

  // ---------------- MÜŞTERİ HESABI ----------------

  function openAccountForm(customer) {
    setSelectedCustomer(customer);
    setAccountForm(emptyAccountForm);
    setAccountError("");
    setShowAccountForm(true);
  }

  function handleAccountFormChange(event) {
    const { name, value } = event.target;

    setAccountForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleAccountSubmit(event) {
    event.preventDefault();

    setAccountError("");

    if (accountForm.username.trim().length < 3) {
      setAccountError("Kullanıcı adı en az 3 karakter olmalıdır.");
      return;
    }

    if (accountForm.password.length < 8) {
      setAccountError("Şifre en az 8 karakter olmalıdır.");
      return;
    }

    const formData = new FormData();

    formData.append("username", accountForm.username.trim());
    formData.append("password", accountForm.password);

    try {
      setSavingAccount(true);

      await apiRequest(
        `/customers/${selectedCustomer.id}/account`,
        {
          method: "POST",
          body: formData,
        }
      );

      setShowAccountForm(false);

      setSuccessMessage(
        `${selectedCustomer.full_name} için giriş hesabı oluşturuldu!`
      );

      setSelectedCustomer(null);
      setAccountForm(emptyAccountForm);

      await loadCustomers();
    } catch (error) {
      setAccountError(error.message || "Hesap oluşturulamadı.");
    } finally {
      setSavingAccount(false);
    }
  }

  // ---------------- SİPARİŞ İŞLEMLERİ ----------------

  function openOrderForm() {
    setOrderForm(emptyOrderForm);
    setOrderFormError("");
    setShowOrderForm(true);

    loadProducts();
    loadCustomers();
  }

  function handleOrderFormChange(event) {
    const { name, value } = event.target;

    setOrderForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  const selectedOrderProduct = products.find(
    (product) => String(product.id) === String(orderForm.product_id)
  );

  async function handleOrderSubmit(event) {
    event.preventDefault();

    setOrderFormError("");

    if (!orderForm.customer_id) {
      setOrderFormError("Lütfen bir müşteri seç.");
      return;
    }

    if (!orderForm.product_id) {
      setOrderFormError("Lütfen bir ürün seç.");
      return;
    }

    const quantity = Number(orderForm.quantity);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000
    ) {
      setOrderFormError("Ürün adedi 1 ile 1000 arasında olmalıdır.");
      return;
    }

    if (!selectedOrderProduct) {
      setOrderFormError(
        "Seçilen ürün bulunamadı. Ürün listesini yenile."
      );
      return;
    }

    if (quantity > selectedOrderProduct.stock_quantity) {
      setOrderFormError(
        `Yeterli stok yok. Mevcut stok: ${selectedOrderProduct.stock_quantity}`
      );
      return;
    }

    const formData = new FormData();

    formData.append("customer_id", orderForm.customer_id);
    formData.append("product_id", orderForm.product_id);
    formData.append("quantity", String(quantity));

    try {
      setSavingOrder(true);

      const result = await apiRequest("/orders/", {
        method: "POST",
        body: formData,
      });

      setShowOrderForm(false);
      setOrderForm(emptyOrderForm);

      setSuccessMessage(
        `Sipariş #${result.order_id} başarıyla oluşturuldu!`
      );

      await Promise.all([
        loadOrders(),
        loadProducts(),
      ]);
    } catch (error) {
      console.error("Sipariş oluşturulamadı:", error);
      setOrderFormError(error.message || "Sipariş oluşturulamadı.");
    } finally {
      setSavingOrder(false);
    }
  }

  async function handleOrderStatusChange(order, newStatus) {
    if (order.status === newStatus) return;

    if (
      newStatus === "Cancelled" &&
      !window.confirm(
        `#${order.id} numaralı siparişi iptal etmek istiyor musun?\n\nSipariş iptal edildiğinde ürün stokları otomatik olarak geri yüklenecektir.`
      )
    ) {
      return;
    }

    const formData = new FormData();
    formData.append("status", newStatus);

    try {
      setUpdatingOrder(order.id);
      setOrdersError("");

      await apiRequest(`/orders/${order.id}/status`, {
        method: "PUT",
        body: formData,
      });

      setSuccessMessage(`Sipariş #${order.id} durumu güncellendi!`);

      await Promise.all([
        loadOrders(),
        loadProducts(),
      ]);
    } catch (error) {
      setOrdersError(
        error.message || "Sipariş durumu güncellenemedi."
      );
    } finally {
      setUpdatingOrder(null);
    }
  }

  // ---------------- HESAPLAMALAR ----------------

  const totalStock = products.reduce(
    (total, product) =>
      total + Number(product.stock_quantity || 0),
    0
  );

  const lowStockProducts = products.filter(
    (product) => Number(product.stock_quantity) <= 5
  );

  const totalSales = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce(
      (total, order) =>
        total + Number(order.total_amount || 0),
      0
    );

  const pendingOrders = orders.filter(
    (order) =>
      !["Delivered", "Cancelled"].includes(order.status)
  );

  const completedOrders = orders.filter(
    (order) => order.status === "Delivered"
  );

  const cancelledOrders = orders.filter(
    (order) => order.status === "Cancelled"
  );

  const validOrders = orders.filter(
    (order) => order.status !== "Cancelled"
  );

  const averageOrderValue =
    validOrders.length > 0
      ? totalSales / validOrders.length
      : 0;

  const deliveryRate =
    validOrders.length > 0
      ? (completedOrders.length / validOrders.length) * 100
      : 0;

  const inventoryValue = products.reduce(
    (total, product) =>
      total +
      Number(product.price || 0) *
        Number(product.stock_quantity || 0),
    0
  );

  const normalStockProducts = products.filter(
    (product) => Number(product.stock_quantity) > 20
  );

  const mediumStockProducts = products.filter(
    (product) =>
      Number(product.stock_quantity) > 5 &&
      Number(product.stock_quantity) <= 20
  );

  const reportOrders = orders.filter((order) => {
    const orderDate = getLocalDateKey(order.created_at);

    if (!orderDate || order.status === "Cancelled") {
      return false;
    }

    return (
      orderDate >= reportStartDate &&
      orderDate <= reportEndDate
    );
  });

  const reportRevenue = reportOrders.reduce(
    (total, order) =>
      total + Number(order.total_amount || 0),
    0
  );

  const reportCompletedOrders = reportOrders.filter(
    (order) => order.status === "Delivered"
  ).length;

  const reportActiveOrders = reportOrders.filter(
    (order) =>
      !["Delivered", "Cancelled"].includes(order.status)
  ).length;

  const reportDailySales = Object.values(
    reportOrders.reduce((groups, order) => {
      const key = getLocalDateKey(order.created_at);

      if (!groups[key]) {
        groups[key] = {
          date: key,
          revenue: 0,
          count: 0,
        };
      }

      groups[key].revenue += Number(order.total_amount || 0);
      groups[key].count += 1;

      return groups;
    }, {})
  ).sort((a, b) => a.date.localeCompare(b.date));

  const reportMaxDailySales = Math.max(
    1,
    ...reportDailySales.map((item) => item.revenue)
  );

  const reportTopProducts = Object.values(
    reportOrders.reduce((groups, order) => {
      (order.items || []).forEach((item) => {
        const name =
          item.product_name ||
          `Ürün #${item.product_id || "?"}`;

        if (!groups[name]) {
          groups[name] = {
            name,
            quantity: 0,
            revenue: 0,
          };
        }

        const quantity = Number(item.quantity || 0);

        groups[name].quantity += quantity;
        groups[name].revenue +=
          Number(item.unit_price || 0) * quantity;
      });

      return groups;
    }, {})
  )
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const reportCancelledOrders = orders.filter((order) => {
    const orderDate = getLocalDateKey(order.created_at);

    return (
      orderDate >= reportStartDate &&
      orderDate <= reportEndDate &&
      order.status === "Cancelled"
    );
  }).length;

  const filteredProducts = products.filter((product) =>
    `${product.name} ${product.description || ""} ${product.id}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredCustomers = customers.filter((customer) =>
    `${customer.full_name} ${customer.email || ""} ${
      customer.phone || ""
    } ${customer.address || ""} ${customer.id}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredOrders = orders.filter((order) => {
    const customerName = getCustomerName(order.customer_id);

    const productNames = (order.items || [])
      .map((item) => item.product_name)
      .join(" ");

    return `${order.id} ${customerName} ${order.status} ${productNames}`
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  // ---------------- OTURUM YÜKLENİRKEN ----------------

  if (authChecking) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f5f6fa",
          color: "#555",
          fontSize: "16px",
        }}
      >
        StockMaster oturumu kontrol ediliyor...
      </div>
    );
  }

  if (!currentUser) {
    return null;
  }

  // ---------------- SAYFA ----------------

  return (
    <div className="app-shell notranslate" translate="no">
      {mobileMenu && (
        <button
          className="mobile-overlay"
          aria-label="Menüyü kapat"
          onClick={() => setMobileMenu(false)}
        />
      )}

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">S</div>
          <div>
            <h2>StockMaster</h2>
            <span>MANAGEMENT SYSTEM</span>
          </div>
        </div>

        <div className="workspace">
          <div className="workspace-avatar">SM</div>
          <div className="workspace-info">
            <strong>StockMaster Store</strong>
            <span>Yönetim Alanı</span>
          </div>
          <span className="workspace-arrow">⌄</span>
        </div>

        <nav className="navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.section}>
              <span className="nav-heading">{group.section}</span>

              {group.items.map((item) => (
                <button
                  key={item.id}
                  className={`nav-item ${
                    activePage === item.id ? "active" : ""
                  }`}
                  onClick={() => changePage(item.id)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {item.label}

                  {activePage === item.id && (
                    <span className="active-dot" />
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item" type="button">
            <span className="nav-icon">⚙</span>
            Ayarlar
          </button>

          <div className="profile">
            <div className="profile-avatar">{userInitials}</div>

            <div className="profile-info">
              <strong>{username}</strong>
              <span>Yönetici hesabı</span>
            </div>

            <button
              type="button"
              className="profile-menu"
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "…" : "↪"}
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-button"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label="Menüyü aç"
            >
              ☰
            </button>

            <div className="breadcrumb">
              <span>StockMaster</span>
              <span className="breadcrumb-separator">/</span>
              <strong>{pageNames[activePage]}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <div className="topbar-date">
              {new Date().toLocaleDateString("tr-TR")}
            </div>

            <button className="icon-button" aria-label="Bildirimler">
              ♧
              <span className="notification-dot" />
            </button>

            <div className="topbar-avatar">{userInitials}</div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">YÖNETİM PANELİ</span>
              <h1>{pageNames[activePage]}</h1>
              <p>
                İşletmenizin genel durumunu buradan takip edebilirsiniz.
              </p>
            </div>

            {activePage === "products" ? (
              <button
                className="primary-button"
                onClick={openAddProductForm}
              >
                <span>＋</span> Yeni Ürün Ekle
              </button>
            ) : activePage === "customers" ? (
              <button
                className="primary-button"
                onClick={openAddCustomerForm}
              >
                <span>＋</span> Yeni Müşteri Ekle
              </button>
            ) : activePage === "orders" ? (
              <button
                className="primary-button"
                onClick={openOrderForm}
              >
                <span>＋</span> Yeni Sipariş Oluştur
              </button>
            ) : activePage === "reports" ||
              activePage === "analytics" ? (
              <button
                className="primary-button"
                onClick={() => {
                  loadOrders();
                  loadProducts();

                  if (activePage === "analytics") {
                    loadCustomers();
                  }
                }}
              >
                ↻ Verileri Yenile
              </button>
            ) : (
              <button
                className="primary-button"
                onClick={() => changePage("products")}
              >
                <span>＋</span> Ürünleri Görüntüle
              </button>
            )}
          </div>

          {successMessage && (
            <div style={successMessageStyle}>
              <span>✓</span> {successMessage}
            </div>
          )}

          {/* ÜRÜN YÖNETİMİ */}

          {activePage === "products" ? (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>Ürünler</h3>
                  <p>Ürünlerini buradan yönetebilirsin</p>
                </div>

                <button
                  className="primary-button"
                  onClick={loadProducts}
                  disabled={productsLoading}
                >
                  {productsLoading ? "Yükleniyor..." : "↻ Yenile"}
                </button>
              </div>

              {productsError && (
                <ErrorMessage>{productsError}</ErrorMessage>
              )}

              {productsLoading ? (
                <p>Ürünler yükleniyor...</p>
              ) : (
                <>
                  <div className="sales-summary">
                    <strong>{products.length}</strong>
                    <span>Toplam ürün çeşidi</span>
                    <strong>{totalStock.toLocaleString("tr-TR")}</strong>
                    <span>Toplam stok adedi</span>
                  </div>

                  <SearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder="Ürün adı, açıklama veya ID ara..."
                  />

                  <div className="table-wrapper">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>ÜRÜN ADI</th>
                          <th>AÇIKLAMA</th>
                          <th>FİYAT</th>
                          <th>STOK</th>
                          <th>İŞLEMLER</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredProducts.map((product) => (
                          <tr key={product.id}>
                            <td>#{product.id}</td>
                            <td><strong>{product.name}</strong></td>
                            <td>{product.description || "Açıklama yok"}</td>
                            <td className="amount">
                              {formatMoney(product.price)}
                            </td>
                            <td>
                              <StatusBadge
                                status={
                                  product.stock_quantity <= 5
                                    ? "Cancelled"
                                    : product.stock_quantity <= 20
                                    ? "Pending"
                                    : "Delivered"
                                }
                                label={`${product.stock_quantity} adet`}
                              />
                            </td>
                            <td>
                              <div style={actionGroupStyle}>
                                <button
                                  onClick={() =>
                                    openEditProductForm(product)
                                  }
                                  style={editButtonStyle}
                                >
                                  Düzenle
                                </button>

                                <button
                                  onClick={() =>
                                    handleDeleteProduct(product)
                                  }
                                  style={deleteButtonStyle}
                                >
                                  Sil
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {filteredProducts.length === 0 && (
                    <EmptyState text="Aramana uygun ürün bulunamadı." />
                  )}
                </>
              )}
            </section>

          /* MÜŞTERİ YÖNETİMİ */

          ) : activePage === "customers" ? (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>Müşteriler</h3>
                  <p>Müşteri kayıtlarını ve giriş hesaplarını yönet</p>
                </div>

                <button
                  className="primary-button"
                  onClick={loadCustomers}
                  disabled={customersLoading}
                >
                  {customersLoading ? "Yükleniyor..." : "↻ Yenile"}
                </button>
              </div>

              {customersError && (
                <ErrorMessage>{customersError}</ErrorMessage>
              )}

              <div className="sales-summary">
                <strong>{customers.length}</strong>
                <span>Toplam müşteri</span>

                <strong>
                  {customers.filter((customer) => customer.email).length}
                </strong>

                <span>E-posta kayıtlı müşteri</span>
              </div>

              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Müşteri adı, e-posta, telefon veya adres ara..."
              />

              {customersLoading ? (
                <p>Müşteriler yükleniyor...</p>
              ) : (
                <>
                  <div className="table-wrapper">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>MÜŞTERİ ADI</th>
                          <th>E-POSTA</th>
                          <th>TELEFON</th>
                          <th>ADRES</th>
                          <th>HESAP</th>
                          <th>İŞLEMLER</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredCustomers.map((customer) => (
                          <tr key={customer.id}>
                            <td>#{customer.id}</td>
                            <td><strong>{customer.full_name}</strong></td>
                            <td>{customer.email || "—"}</td>
                            <td>{customer.phone || "—"}</td>
                            <td>{customer.address || "—"}</td>
                            <td>
                              {customer.email ? (
                                <StatusBadge
                                  status="Pending"
                                  label="Hesap kontrol edilmeli"
                                />
                              ) : (
                                <StatusBadge
                                  status="Cancelled"
                                  label="E-posta yok"
                                />
                              )}
                            </td>
                            <td>
                              <div style={actionGroupStyle}>
                                <button
                                  onClick={() =>
                                    openEditCustomerForm(customer)
                                  }
                                  style={editButtonStyle}
                                >
                                  Düzenle
                                </button>

                                <button
                                  onClick={() =>
                                    openAccountForm(customer)
                                  }
                                  disabled={!customer.email}
                                  style={{
                                    ...editButtonStyle,
                                    opacity: customer.email ? 1 : 0.5,
                                  }}
                                >
                                  Hesap Oluştur
                                </button>

                                <button
                                  onClick={() =>
                                    handleDeleteCustomer(customer)
                                  }
                                  style={deleteButtonStyle}
                                >
                                  Sil
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {filteredCustomers.length === 0 && (
                    <EmptyState text="Aramana uygun müşteri bulunamadı." />
                  )}
                </>
              )}
            </section>

          /* SİPARİŞ YÖNETİMİ */

          ) : activePage === "orders" ? (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3>Siparişler</h3>
                  <p>Gerçek sipariş kayıtlarını görüntüle ve yönet</p>
                </div>

                <button
                  className="primary-button"
                  onClick={() => {
                    loadOrders();
                    loadProducts();
                    loadCustomers();
                  }}
                  disabled={ordersLoading}
                >
                  {ordersLoading ? "Yükleniyor..." : "↻ Yenile"}
                </button>
              </div>

              <div className="stats-grid" style={{ margin: "20px 0" }}>
                <MiniStat title="Toplam Sipariş" value={orders.length} />
                <MiniStat
                  title="Bekleyen / Devam Eden"
                  value={pendingOrders.length}
                />
                <MiniStat
                  title="Tamamlanan"
                  value={completedOrders.length}
                />
                <MiniStat
                  title="Toplam Satış"
                  value={formatMoney(totalSales)}
                />
              </div>

              {ordersError && (
                <ErrorMessage>{ordersError}</ErrorMessage>
              )}

              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Sipariş numarası, müşteri veya ürün ara..."
              />

              {ordersLoading ? (
                <p>Siparişler yükleniyor...</p>
              ) : (
                <>
                  <div className="table-wrapper">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>SİPARİŞ NO</th>
                          <th>MÜŞTERİ</th>
                          <th>ÜRÜNLER</th>
                          <th>TUTAR</th>
                          <th>TARİH</th>
                          <th>DURUM</th>
                          <th>İŞLEMLER</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredOrders.map((order) => (
                          <Fragment key={order.id}>
                            <tr>
                              <td className="order-id">#{order.id}</td>

                              <td>
                                <strong>
                                  {getCustomerName(order.customer_id)}
                                </strong>
                              </td>

                              <td>
                                {(order.items || []).length} ürün çeşidi
                              </td>

                              <td className="amount">
                                {formatMoney(order.total_amount)}
                              </td>

                              <td>
                                {order.created_at
                                  ? new Date(
                                      order.created_at
                                    ).toLocaleDateString("tr-TR")
                                  : "—"}
                              </td>

                              <td>
                                <StatusBadge
                                  status={order.status}
                                  label={getStatusLabel(order.status)}
                                />
                              </td>

                              <td>
                                <button
                                  style={editButtonStyle}
                                  onClick={() =>
                                    setExpandedOrder(
                                      expandedOrder === order.id
                                        ? null
                                        : order.id
                                    )
                                  }
                                >
                                  {expandedOrder === order.id
                                    ? "Gizle"
                                    : "Detaylar"}
                                </button>
                              </td>
                            </tr>

                            {expandedOrder === order.id && (
                              <tr>
                                <td colSpan="7">
                                  <div style={orderDetailsStyle}>
                                    <strong>Sipariş detayları</strong>

                                    <div className="table-wrapper">
                                      <table className="orders-table">
                                        <thead>
                                          <tr>
                                            <th>ÜRÜN</th>
                                            <th>ÜRÜN ID</th>
                                            <th>ADET</th>
                                            <th>BİRİM FİYAT</th>
                                            <th>ARA TOPLAM</th>
                                          </tr>
                                        </thead>

                                        <tbody>
                                          {(order.items || []).map(
                                            (item, index) => (
                                              <tr
                                                key={`${order.id}-${item.product_id}-${index}`}
                                              >
                                                <td>{item.product_name}</td>
                                                <td>#{item.product_id}</td>
                                                <td>{item.quantity}</td>
                                                <td>
                                                  {formatMoney(item.unit_price)}
                                                </td>
                                                <td>
                                                  {formatMoney(
                                                    Number(item.unit_price) *
                                                      Number(item.quantity)
                                                  )}
                                                </td>
                                              </tr>
                                            )
                                          )}
                                        </tbody>
                                      </table>
                                    </div>

                                    <div style={statusUpdateStyle}>
                                      <label htmlFor={`status-${order.id}`}>
                                        Sipariş durumunu güncelle
                                      </label>

                                      <select
                                        id={`status-${order.id}`}
                                        value={order.status}
                                        disabled={
                                          updatingOrder === order.id ||
                                          order.status === "Cancelled"
                                        }
                                        onChange={(event) =>
                                          handleOrderStatusChange(
                                            order,
                                            event.target.value
                                          )
                                        }
                                        style={selectStyle}
                                      >
                                        {orderStatuses.map((status) => (
                                          <option
                                            key={status.value}
                                            value={status.value}
                                          >
                                            {status.label}
                                          </option>
                                        ))}
                                      </select>

                                      {updatingOrder === order.id && (
                                        <span>Güncelleniyor...</span>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {filteredOrders.length === 0 && (
                    <EmptyState text="Henüz sipariş bulunmuyor veya aramana uygun sonuç yok." />
                  )}
                </>
              )}
            </section>

          /* RAPORLAR */

          ) : activePage === "reports" ? (
            <>
              <section className="panel report-filter-panel">
                <div className="panel-header">
                  <div>
                    <h3>Rapor Dönemi</h3>
                    <p>
                      Gerçek sipariş kayıtlarına göre tarih aralığını seç
                    </p>
                  </div>

                  <button
                    className="primary-button"
                    onClick={loadOrders}
                    disabled={ordersLoading}
                  >
                    {ordersLoading ? "Yükleniyor..." : "↻ Verileri Yenile"}
                  </button>
                </div>

                <div className="report-date-controls">
                  <label>
                    <span>Başlangıç tarihi</span>
                    <input
                      type="date"
                      value={reportStartDate}
                      max={reportEndDate}
                      onChange={(event) =>
                        setReportStartDate(event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span>Bitiş tarihi</span>
                    <input
                      type="date"
                      value={reportEndDate}
                      min={reportStartDate}
                      onChange={(event) =>
                        setReportEndDate(event.target.value)
                      }
                    />
                  </label>
                </div>

                {ordersError && (
                  <ErrorMessage>{ordersError}</ErrorMessage>
                )}

                {ordersLoading && (
                  <p className="report-hint">
                    Sipariş verileri yükleniyor...
                  </p>
                )}
              </section>

              <section className="stats-grid report-stats-grid">
                <StatCard
                  title="Toplam Ciro"
                  value={formatMoney(reportRevenue)}
                  change="İptal hariç"
                  note="seçilen dönem"
                  icon="₺"
                  color="green"
                />

                <StatCard
                  title="Sipariş Sayısı"
                  value={reportOrders.length}
                  change="Geçerli sipariş"
                  note="seçilen dönem"
                  icon="▤"
                  color="purple"
                />

                <StatCard
                  title="Tamamlanan"
                  value={reportCompletedOrders}
                  change="Teslim edildi"
                  note="sipariş"
                  icon="✓"
                  color="blue"
                />

                <StatCard
                  title="Devam Eden"
                  value={reportActiveOrders}
                  change="İşlemde"
                  note="sipariş"
                  icon="◷"
                  color="orange"
                />
              </section>

              <section className="dashboard-grid report-main-grid">
                <div className="panel report-chart-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Günlük Satış Grafiği</h3>
                      <p>Seçilen dönemdeki günlük ciro</p>
                    </div>

                    <strong className="report-panel-total">
                      {formatMoney(reportRevenue)}
                    </strong>
                  </div>

                  {reportDailySales.length ? (
                    <div className="report-bars">
                      {reportDailySales.slice(-14).map((item) => (
                        <div
                          className="report-bar-column"
                          key={item.date}
                          title={`${item.date}: ${formatMoney(item.revenue)}`}
                        >
                          <strong>{formatMoney(item.revenue)}</strong>

                          <div className="report-bar-track">
                            <div
                              className="report-bar"
                              style={{
                                height: `${Math.max(
                                  5,
                                  (item.revenue / reportMaxDailySales) * 100
                                )}%`,
                              }}
                            />
                          </div>

                          <span>
                            {new Date(
                              `${item.date}T12:00:00`
                            ).toLocaleDateString("tr-TR", {
                              day: "2-digit",
                              month: "2-digit",
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState text="Bu tarih aralığında satış kaydı bulunmuyor." />
                  )}
                </div>

                <div className="panel report-status-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Sipariş Durumu</h3>
                      <p>Seçilen tarih aralığı</p>
                    </div>
                  </div>

                  <div className="report-status-list">
                    <div>
                      <span className="report-status-dot done" />
                      Teslim edilen
                      <strong>{reportCompletedOrders}</strong>
                    </div>

                    <div>
                      <span className="report-status-dot active" />
                      Devam eden
                      <strong>{reportActiveOrders}</strong>
                    </div>

                    <div>
                      <span className="report-status-dot cancelled" />
                      İptal edilen
                      <strong>{reportCancelledOrders}</strong>
                    </div>
                  </div>

                  <div className="report-status-footnote">
                    Ciro hesaplamasına iptal edilen siparişler dahil edilmez.
                  </div>
                </div>
              </section>

              <section className="panel report-products-panel">
                <div className="panel-header">
                  <div>
                    <h3>En Çok Satılan Ürünler</h3>
                    <p>
                      Seçilen dönemde satılan ürün adetlerine göre
                    </p>
                  </div>
                </div>

                {reportTopProducts.length ? (
                  <div className="table-wrapper">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>SIRA</th>
                          <th>ÜRÜN</th>
                          <th>SATILAN ADET</th>
                          <th>ÜRÜN CİROSU</th>
                        </tr>
                      </thead>

                      <tbody>
                        {reportTopProducts.map((item, index) => (
                          <tr key={item.name}>
                            <td>
                              <span className="report-rank">
                                {index + 1}
                              </span>
                            </td>

                            <td><strong>{item.name}</strong></td>

                            <td>
                              {item.quantity.toLocaleString("tr-TR")} adet
                            </td>

                            <td className="amount">
                              {formatMoney(item.revenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState text="Bu tarih aralığında ürün satışı bulunmuyor." />
                )}
              </section>
            </>

          /* ANALİZLER */

          ) : activePage === "analytics" ? (
            <>
              {productsError && (
                <ErrorMessage>{productsError}</ErrorMessage>
              )}

              {customersError && (
                <ErrorMessage>{customersError}</ErrorMessage>
              )}

              {ordersError && (
                <ErrorMessage>{ordersError}</ErrorMessage>
              )}

              <section className="stats-grid">
                <StatCard
                  title="Toplam Ürün"
                  value={productsLoading ? "..." : products.length}
                  change={`${totalStock.toLocaleString("tr-TR")} adet`}
                  note="toplam stok"
                  icon="□"
                  color="purple"
                />

                <StatCard
                  title="Toplam Müşteri"
                  value={customersLoading ? "..." : customers.length}
                  change="Kayıtlı"
                  note="müşteri"
                  icon="♙"
                  color="blue"
                />

                <StatCard
                  title="Toplam Sipariş"
                  value={ordersLoading ? "..." : orders.length}
                  change={`${pendingOrders.length} aktif`}
                  note="sipariş"
                  icon="▤"
                  color="orange"
                />

                <StatCard
                  title="Toplam Satış"
                  value={formatMoney(totalSales)}
                  change="İptaller hariç"
                  note="sipariş toplamı"
                  icon="₺"
                  color="green"
                />

                <StatCard
                  title="Ortalama Sipariş"
                  value={formatMoney(averageOrderValue)}
                  change={`${validOrders.length} geçerli sipariş`}
                  note="sipariş başına"
                  icon="◈"
                  color="blue"
                />

                <StatCard
                  title="Teslimat Oranı"
                  value={`%${deliveryRate.toFixed(1)}`}
                  change={`${completedOrders.length} teslimat`}
                  note="geçerli siparişlerde"
                  icon="✓"
                  color="green"
                />
              </section>

              <section className="dashboard-grid">
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3>Stok Analizi</h3>
                      <p>Ürün envanterinin dağılımı</p>
                    </div>
                  </div>

                  <div className="stock-total">
                    <strong>{totalStock.toLocaleString("tr-TR")}</strong>
                    <span>Toplam stok adedi</span>
                  </div>

                  <div className="stock-legend">
                    <Legend
                      color="green"
                      label="Normal stok"
                      value={normalStockProducts.length}
                    />

                    <Legend
                      color="orange"
                      label="Az stok"
                      value={mediumStockProducts.length}
                    />

                    <Legend
                      color="red"
                      label="Kritik stok"
                      value={lowStockProducts.length}
                    />
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3>Sipariş Analizi</h3>
                      <p>Sipariş durumlarının genel görünümü</p>
                    </div>
                  </div>

                  <div className="report-status-list">
                    <div>
                      <span className="report-status-dot done" />
                      Teslim edilen
                      <strong>{completedOrders.length}</strong>
                    </div>

                    <div>
                      <span className="report-status-dot active" />
                      Devam eden
                      <strong>{pendingOrders.length}</strong>
                    </div>

                    <div>
                      <span className="report-status-dot cancelled" />
                      İptal edilen
                      <strong>{cancelledOrders.length}</strong>
                    </div>
                  </div>
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3>Envanter Değeri</h3>
                      <p>
                        Mevcut stokların toplam satış fiyatı değeri
                      </p>
                    </div>
                  </div>

                  <div className="stock-total">
                    <strong>{formatMoney(inventoryValue)}</strong>
                    <span>
                      Mevcut stok adedi × ürün satış fiyatı
                    </span>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h3>Satış Performansı</h3>
                      <p>Genel sipariş performansı</p>
                    </div>
                  </div>

                  <div className="report-status-list">
                    <div>
                      Toplam geçerli sipariş
                      <strong>{validOrders.length}</strong>
                    </div>

                    <div>
                      Ortalama sipariş tutarı
                      <strong>{formatMoney(averageOrderValue)}</strong>
                    </div>

                    <div>
                      Teslimat oranı
                      <strong>%{deliveryRate.toFixed(1)}</strong>
                    </div>
                  </div>
                </div>
              </section>

              <section className="panel report-products-panel">
                <div className="panel-header">
                  <div>
                    <h3>Kritik Stoktaki Ürünler</h3>
                    <p>Stok miktarı 5 ve altında olan ürünler</p>
                  </div>
                </div>

                {lowStockProducts.length ? (
                  <div className="table-wrapper">
                    <table className="orders-table">
                      <thead>
                        <tr>
                          <th>ÜRÜN</th>
                          <th>MEVCUT STOK</th>
                          <th>FİYAT</th>
                        </tr>
                      </thead>

                      <tbody>
                        {lowStockProducts.map((product) => (
                          <tr key={product.id}>
                            <td><strong>{product.name}</strong></td>

                            <td>
                              <StatusBadge
                                status="Cancelled"
                                label={`${product.stock_quantity} adet`}
                              />
                            </td>

                            <td className="amount">
                              {formatMoney(product.price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState text="Kritik stokta ürün bulunmuyor." />
                )}
              </section>
            </>

          /* GENEL BAKIŞ */

          ) : (
            <>
              {activePage === "dashboard" ? (
                <>
                  <section className="stats-grid">
                    <StatCard
                      title="Toplam Ürün"
                      value={productsLoading ? "..." : products.length}
                      change={`${totalStock.toLocaleString("tr-TR")} adet`}
                      note="toplam stok"
                      icon="□"
                      color="purple"
                    />

                    <StatCard
                      title="Toplam Müşteri"
                      value={customersLoading ? "..." : customers.length}
                      change="Kayıtlı"
                      note="müşteri"
                      icon="♙"
                      color="blue"
                    />

                    <StatCard
                      title="Toplam Sipariş"
                      value={ordersLoading ? "..." : orders.length}
                      change={`${pendingOrders.length} aktif`}
                      note="sipariş"
                      icon="▤"
                      color="orange"
                    />

                    <StatCard
                      title="Toplam Satış"
                      value={formatMoney(totalSales)}
                      change="İptaller hariç"
                      note="sipariş toplamı"
                      icon="₺"
                      color="green"
                    />
                  </section>

                  <section className="dashboard-grid">
                    <div className="panel sales-panel">
                      <div className="panel-header">
                        <div>
                          <h3>Satış Özeti</h3>
                          <p>
                            Mevcut siparişlerden hesaplanan toplam satış
                          </p>
                        </div>
                      </div>

                      <div className="sales-summary">
                        <strong>{formatMoney(totalSales)}</strong>
                        <span>İptal edilen siparişler hariç</span>
                      </div>

                      <div style={{ padding: "15px 0" }}>
                        <div style={summaryLineStyle}>
                          <span>Toplam sipariş</span>
                          <strong>{orders.length}</strong>
                        </div>

                        <div style={summaryLineStyle}>
                          <span>Devam eden sipariş</span>
                          <strong>{pendingOrders.length}</strong>
                        </div>

                        <div style={summaryLineStyle}>
                          <span>Teslim edilen</span>
                          <strong>{completedOrders.length}</strong>
                        </div>

                        <div style={summaryLineStyle}>
                          <span>İptal edilen</span>
                          <strong>{cancelledOrders.length}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="panel stock-panel">
                      <div className="panel-header">
                        <div>
                          <h3>Stok Durumu</h3>
                          <p>Gerçek ürün envanteri</p>
                        </div>
                      </div>

                      <div className="stock-total">
                        <strong>{totalStock.toLocaleString("tr-TR")}</strong>
                        <span>Toplam stok adedi</span>
                      </div>

                      <div className="stock-legend">
                        <Legend
                          color="green"
                          label="Normal stok"
                          value={normalStockProducts.length}
                        />

                        <Legend
                          color="orange"
                          label="Az stok"
                          value={mediumStockProducts.length}
                        />

                        <Legend
                          color="red"
                          label="Kritik stok"
                          value={lowStockProducts.length}
                        />
                      </div>

                      <button
                        className="text-link"
                        onClick={() => changePage("products")}
                      >
                        Tüm ürünleri görüntüle →
                      </button>
                    </div>
                  </section>

                  <section className="dashboard-grid bottom-grid">
                    <div className="panel orders-panel">
                      <div className="panel-header">
                        <div>
                          <h3>Son Siparişler</h3>
                          <p>Veritabanındaki son siparişler</p>
                        </div>

                        <button
                          className="text-link"
                          onClick={() => changePage("orders")}
                        >
                          Tümünü gör →
                        </button>
                      </div>

                      <OrderTable
                        orders={orders.slice(0, 5)}
                        getCustomerName={getCustomerName}
                      />
                    </div>

                    <div className="panel low-stock-panel">
                      <div className="panel-header">
                        <div>
                          <h3>Stok Uyarıları</h3>
                          <p>Yenilenmesi gereken ürünler</p>
                        </div>

                        <span className="warning-count">
                          {lowStockProducts.length}
                        </span>
                      </div>

                      <div className="low-stock-list">
                        {lowStockProducts.map((product) => (
                          <div
                            className="low-stock-item"
                            key={product.id}
                          >
                            <div className="product-placeholder">□</div>

                            <div className="low-stock-info">
                              <strong>{product.name}</strong>
                              <span>Ürün #{product.id}</span>
                            </div>

                            <div className="stock-quantity">
                              <strong>
                                {product.stock_quantity} adet
                              </strong>
                              <span>Kritik stok</span>
                            </div>
                          </div>
                        ))}

                        {lowStockProducts.length === 0 && (
                          <p>Kritik stokta ürün bulunmuyor.</p>
                        )}
                      </div>

                      <button
                        className="text-link"
                        onClick={() => changePage("products")}
                      >
                        Stokları yönet →
                      </button>
                    </div>
                  </section>
                </>
              ) : (
                <section className="panel page-placeholder">
                  <div className="placeholder-icon">▦</div>
                  <h2>{pageNames[activePage]}</h2>
                  <p>
                    Bu bölümün ayrıntılarını sonraki geliştirme aşamasında
                    oluşturacağız.
                  </p>

                  <button
                    className="primary-button"
                    onClick={() => changePage("dashboard")}
                  >
                    Genel bakışa dön
                  </button>
                </section>
              )}
            </>
          )}

          <footer className="footer">
            <span>© 2026 StockMaster. Tüm hakları saklıdır.</span>
            <span>Yönetim Paneli <b>•</b> v2.1.0</span>
          </footer>
        </div>
      </main>

      {/* ÜRÜN FORMU */}

      {showProductForm && (
        <Modal
          onClose={() =>
            !savingProduct && setShowProductForm(false)
          }
        >
          <ModalHeader
            title={editingProduct ? "Ürünü Düzenle" : "Yeni Ürün Ekle"}
            onClose={() => setShowProductForm(false)}
          />

          <form onSubmit={handleProductSubmit}>
            <FormField label="Ürün adı">
              <input
                name="name"
                value={productForm.name}
                onChange={handleProductFormChange}
                placeholder="Örn. Kablosuz Kulaklık"
                required
                style={inputStyle}
              />
            </FormField>

            <FormField label="Açıklama">
              <textarea
                name="description"
                value={productForm.description}
                onChange={handleProductFormChange}
                rows="3"
                style={{
                  ...inputStyle,
                  resize: "vertical",
                }}
              />
            </FormField>

            <div style={twoColumnStyle}>
              <FormField label="Fiyat (₺)">
                <input
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={productForm.price}
                  onChange={handleProductFormChange}
                  required
                  style={inputStyle}
                />
              </FormField>

              <FormField label="Stok adedi">
                <input
                  name="stock_quantity"
                  type="number"
                  min="0"
                  step="1"
                  value={productForm.stock_quantity}
                  onChange={handleProductFormChange}
                  required
                  style={inputStyle}
                />
              </FormField>
            </div>

            {formError && <ErrorMessage>{formError}</ErrorMessage>}

            <ModalActions
              onCancel={() => setShowProductForm(false)}
              saving={savingProduct}
              submitText={
                editingProduct
                  ? "Değişiklikleri Kaydet"
                  : "Ürünü Kaydet"
              }
            />
          </form>
        </Modal>
      )}

      {/* MÜŞTERİ FORMU */}

      {showCustomerForm && (
        <Modal
          onClose={() =>
            !savingCustomer && setShowCustomerForm(false)
          }
        >
          <ModalHeader
            title={
              editingCustomer
                ? "Müşteriyi Düzenle"
                : "Yeni Müşteri Ekle"
            }
            onClose={() => setShowCustomerForm(false)}
          />

          <form onSubmit={handleCustomerSubmit}>
            <FormField label="Ad Soyad">
              <input
                name="full_name"
                value={customerForm.full_name}
                onChange={handleCustomerFormChange}
                required
                style={inputStyle}
              />
            </FormField>

            <FormField label="E-posta adresi">
              <input
                name="email"
                type="email"
                value={customerForm.email}
                onChange={handleCustomerFormChange}
                style={inputStyle}
              />
            </FormField>

            <FormField label="Telefon">
              <input
                name="phone"
                value={customerForm.phone}
                onChange={handleCustomerFormChange}
                style={inputStyle}
              />
            </FormField>

            <FormField label="Adres">
              <textarea
                name="address"
                value={customerForm.address}
                onChange={handleCustomerFormChange}
                rows="3"
                style={{
                  ...inputStyle,
                  resize: "vertical",
                }}
              />
            </FormField>

            {customerFormError && (
              <ErrorMessage>{customerFormError}</ErrorMessage>
            )}

            <ModalActions
              onCancel={() => setShowCustomerForm(false)}
              saving={savingCustomer}
              submitText={
                editingCustomer
                  ? "Değişiklikleri Kaydet"
                  : "Müşteriyi Kaydet"
              }
            />
          </form>
        </Modal>
      )}

      {/* MÜŞTERİ HESABI FORMU */}

      {showAccountForm && selectedCustomer && (
        <Modal
          onClose={() =>
            !savingAccount && setShowAccountForm(false)
          }
        >
          <ModalHeader
            title="Müşteri Giriş Hesabı"
            onClose={() => setShowAccountForm(false)}
          />

          <div style={infoBoxStyle}>
            <strong>{selectedCustomer.full_name}</strong>
            <p style={{ margin: "5px 0 0", color: "#666" }}>
              {selectedCustomer.email}
            </p>
          </div>

          <form onSubmit={handleAccountSubmit}>
            <FormField label="Kullanıcı adı">
              <input
                name="username"
                value={accountForm.username}
                onChange={handleAccountFormChange}
                minLength="3"
                required
                style={inputStyle}
              />
            </FormField>

            <FormField label="Şifre">
              <input
                name="password"
                type="password"
                value={accountForm.password}
                onChange={handleAccountFormChange}
                minLength="8"
                required
                style={inputStyle}
              />
            </FormField>

            {accountError && (
              <ErrorMessage>{accountError}</ErrorMessage>
            )}

            <ModalActions
              onCancel={() => setShowAccountForm(false)}
              saving={savingAccount}
              submitText="Giriş Hesabı Oluştur"
            />
          </form>
        </Modal>
      )}

      {/* YENİ SİPARİŞ FORMU */}

      {showOrderForm && (
        <Modal
          onClose={() =>
            !savingOrder && setShowOrderForm(false)
          }
        >
          <ModalHeader
            title="Yeni Sipariş Oluştur"
            onClose={() => setShowOrderForm(false)}
          />

          <form onSubmit={handleOrderSubmit}>
            <FormField label="Müşteri seç">
              <select
                name="customer_id"
                value={orderForm.customer_id}
                onChange={handleOrderFormChange}
                required
                style={inputStyle}
              >
                <option value="">Müşteri seçiniz</option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.full_name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Ürün seç">
              <select
                name="product_id"
                value={orderForm.product_id}
                onChange={handleOrderFormChange}
                required
                style={inputStyle}
              >
                <option value="">Ürün seçiniz</option>

                {products
                  .filter((product) => product.stock_quantity > 0)
                  .map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatMoney(product.price)} (Stok:{" "}
                      {product.stock_quantity})
                    </option>
                  ))}
              </select>
            </FormField>

            {selectedOrderProduct && (
              <div style={infoBoxStyle}>
                <div style={summaryLineStyle}>
                  <span>Ürün fiyatı</span>
                  <strong>
                    {formatMoney(selectedOrderProduct.price)}
                  </strong>
                </div>

                <div style={summaryLineStyle}>
                  <span>Mevcut stok</span>
                  <strong>
                    {selectedOrderProduct.stock_quantity} adet
                  </strong>
                </div>

                <div style={summaryLineStyle}>
                  <span>Seçilen adet</span>
                  <strong>{Number(orderForm.quantity) || 0}</strong>
                </div>

                <div style={summaryLineStyle}>
                  <span>Sipariş toplamı</span>
                  <strong>
                    {formatMoney(
                      Number(selectedOrderProduct.price) *
                        (Number(orderForm.quantity) || 0)
                    )}
                  </strong>
                </div>
              </div>
            )}

            <FormField label="Ürün adedi">
              <input
                name="quantity"
                type="number"
                min="1"
                max="1000"
                step="1"
                value={orderForm.quantity}
                onChange={handleOrderFormChange}
                required
                style={inputStyle}
              />
            </FormField>

            <p style={{ color: "#777", fontSize: "13px" }}>
              Sipariş oluşturulduğunda seçilen ürünün stoğu otomatik
              olarak azaltılır.
            </p>

            {orderFormError && (
              <ErrorMessage>{orderFormError}</ErrorMessage>
            )}

            <ModalActions
              onCancel={() => setShowOrderForm(false)}
              saving={savingOrder}
              submitText="Siparişi Oluştur"
            />
          </form>
        </Modal>
      )}
    </div>
  );
}

// ---------------- YARDIMCI FONKSİYONLAR ----------------

function formatMoney(value) {
  return Number(value || 0).toLocaleString("tr-TR", {
    style: "currency",
    currency: "TRY",
  });
}

function getStatusLabel(status) {
  return (
    orderStatuses.find((item) => item.value === status)?.label ||
    status
  );
}

// ---------------- ORTAK BİLEŞENLER ----------------

function Modal({ children, onClose }) {
  return (
    <div onClick={onClose} style={modalOverlayStyle}>
      <div
        onClick={(event) => event.stopPropagation()}
        style={modalContentStyle}
      >
        {children}
      </div>
    </div>
  );
}

function ModalHeader({ title, onClose }) {
  return (
    <div style={modalHeaderStyle}>
      <div>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <p style={{ color: "#777", marginBottom: 0 }}>
          Bilgileri aşağıdan düzenleyebilirsin.
        </p>
      </div>

      <button
        type="button"
        onClick={onClose}
        style={closeButtonStyle}
      >
        ×
      </button>
    </div>
  );
}

function FormField({ label, children }) {
  return (
    <div style={{ marginBottom: "16px" }}>
      <label style={{ display: "block", marginBottom: "7px" }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function ErrorMessage({ children }) {
  return (
    <p role="alert" style={{ color: "#c62828", margin: "12px 0" }}>
      {children}
    </p>
  );
}

function ModalActions({ onCancel, saving, submitText }) {
  return (
    <div style={modalActionsStyle}>
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        style={secondaryButtonStyle}
      >
        Vazgeç
      </button>

      <button
        type="submit"
        disabled={saving}
        className="primary-button"
      >
        {saving ? "Kaydediliyor..." : submitText}
      </button>
    </div>
  );
}

function SearchInput({ value, onChange, placeholder }) {
  return (
    <div style={{ margin: "20px 0" }}>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={inputStyle}
      />
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <p style={{ padding: "20px 0", color: "#777" }}>
      {text}
    </p>
  );
}

function StatusBadge({ status, label }) {
  const className =
    status === "Delivered"
      ? "status-done"
      : status === "Cancelled"
      ? "status-cancelled"
      : status === "Shipped"
      ? "status-shipping"
      : status === "Preparing" || status === "Packing"
      ? "status-pending"
      : "status-pending";

  return <span className={`status ${className}`}>{label}</span>;
}

function MiniStat({ title, value }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
      </div>

      <strong
        className="stat-value"
        style={{ fontSize: "21px" }}
      >
        {value}
      </strong>
    </div>
  );
}

function StatCard({
  title,
  value,
  change,
  note,
  icon,
  color,
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <div className={`stat-icon ${color}`}>{icon}</div>
      </div>

      <strong className="stat-value">{value}</strong>

      <div className="stat-bottom">
        <span className="positive">{change}</span>
        <span>{note}</span>
      </div>
    </div>
  );
}

function Legend({ color, label, value }) {
  return (
    <div className="legend-item">
      <span className={`legend-dot ${color}`} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function OrderTable({ orders, getCustomerName }) {
  return (
    <div className="table-wrapper">
      <table className="orders-table">
        <thead>
          <tr>
            <th>SİPARİŞ NO</th>
            <th>MÜŞTERİ</th>
            <th>ÜRÜN</th>
            <th>TUTAR</th>
            <th>DURUM</th>
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="order-id">#{order.id}</td>
              <td>{getCustomerName(order.customer_id)}</td>

              <td>
                {(order.items || [])
                  .map((item) => item.product_name)
                  .join(", ") || "—"}
              </td>

              <td className="amount">
                {formatMoney(order.total_amount)}
              </td>

              <td>
                <StatusBadge
                  status={order.status}
                  label={getStatusLabel(order.status)}
                />
              </td>
            </tr>
          ))}

          {orders.length === 0 && (
            <tr>
              <td colSpan="5">Henüz sipariş bulunmuyor.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------------- STİLLER ----------------

const inputStyle = {
  width: "100%",
  maxWidth: "100%",
  padding: "12px",
  border: "1px solid #ddd",
  borderRadius: "7px",
  fontSize: "14px",
  boxSizing: "border-box",
};

const selectStyle = {
  padding: "10px 12px",
  border: "1px solid #ddd",
  borderRadius: "7px",
  background: "#fff",
  minWidth: "190px",
  fontSize: "14px",
};

const secondaryButtonStyle = {
  padding: "10px 16px",
  border: "1px solid #ddd",
  borderRadius: "7px",
  background: "#fff",
  cursor: "pointer",
};

const editButtonStyle = {
  padding: "7px 10px",
  border: "1px solid #ddd",
  borderRadius: "6px",
  background: "#f7f7ff",
  color: "#555",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const deleteButtonStyle = {
  padding: "7px 10px",
  border: "1px solid #efb5b5",
  color: "#c62828",
  background: "#fff5f5",
  borderRadius: "6px",
  cursor: "pointer",
};

const actionGroupStyle = {
  display: "flex",
  gap: "7px",
  flexWrap: "wrap",
};

const modalOverlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "20px",
  zIndex: 1000,
};

const modalContentStyle = {
  background: "#fff",
  width: "100%",
  maxWidth: "520px",
  padding: "28px",
  borderRadius: "14px",
  boxShadow: "0 15px 50px rgba(0,0,0,0.2)",
  maxHeight: "90vh",
  overflowY: "auto",
};

const modalHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "22px",
  gap: "15px",
};

const closeButtonStyle = {
  border: "none",
  background: "transparent",
  fontSize: "25px",
  cursor: "pointer",
};

const modalActionsStyle = {
  display: "flex",
  justifyContent: "flex-end",
  gap: "10px",
  marginTop: "20px",
};

const twoColumnStyle = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "14px",
};

const successMessageStyle = {
  padding: "12px 16px",
  marginBottom: "18px",
  borderRadius: "8px",
  background: "#eaf7ee",
  color: "#237a3b",
};

const infoBoxStyle = {
  padding: "13px",
  background: "#f5f3ff",
  borderRadius: "8px",
  marginBottom: "20px",
};

const orderDetailsStyle = {
  padding: "16px",
  background: "#faf9ff",
  borderRadius: "8px",
};

const statusUpdateStyle = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  flexWrap: "wrap",
  marginTop: "18px",
};

const summaryLineStyle = {
  display: "flex",
  justifyContent: "space-between",
  gap: "15px",
  padding: "7px 0",
};

export default App;
