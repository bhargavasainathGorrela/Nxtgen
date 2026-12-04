import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiUrl } from "../api";
import AccountReport from "./AccountReport";
import CustomerSuppliers from "./CustomerSuppliers";
import FirmDetails from "./FirmDetails";
import Items from "./Items";
import MasterEntry, { masterConfigs } from "./MasterEntry";
import TransactionScreen from "./TransactionScreen";
import "./Home.css";

const USER_STORAGE_KEY = "stockwise-user";
const LOCAL_SETTINGS_STORAGE_KEYS = {
  pageBackground: "stockwise-local-page-background",
  screenBackground: "stockwise-local-screen-background",
  textColor: "stockwise-local-text-color",
  textBackground: "stockwise-local-text-background",
  fontSize: "stockwise-local-font-size",
};
const LOCAL_THEME_PRESET_STORAGE_KEY = "stockwise-local-theme-preset";
const LOCAL_THEME_PRESETS = [
  {
    id: "default",
    label: "Default",
    mode: null,
    colors: null,
    preview: "linear-gradient(135deg, #f7f9f8 50%, #1a241f 50%)",
  },
  {
    id: "light",
    label: "Light",
    mode: "light",
    colors: {
      pageBackground: "#f7f9f8",
      screenBackground: "#ffffff",
      textColor: "#17231f",
      textBackground: "#ffffff",
    },
    preview: "linear-gradient(135deg, #f7f9f8 50%, #ffffff 50%)",
  },
  {
    id: "dark",
    label: "Dark",
    mode: "dark",
    colors: {
      pageBackground: "#111815",
      screenBackground: "#1a241f",
      textColor: "#e3ebe6",
      textBackground: "#222f28",
    },
    preview: "linear-gradient(135deg, #111815 50%, #1a241f 50%)",
  },
  {
    id: "ocean",
    label: "Ocean",
    mode: "light",
    colors: {
      pageBackground: "#eaf3f8",
      screenBackground: "#f8fcff",
      textColor: "#17364b",
      textBackground: "#edf6fb",
    },
    preview: "linear-gradient(135deg, #eaf3f8 50%, #17364b 50%)",
  },
  {
    id: "lavender",
    label: "Lavender",
    mode: "light",
    colors: {
      pageBackground: "#f1eef8",
      screenBackground: "#fbfaff",
      textColor: "#352d4a",
      textBackground: "#f5f2fb",
    },
    preview: "linear-gradient(135deg, #f1eef8 50%, #352d4a 50%)",
  },
];
function getStoredColorSetting(key) {
  const value = localStorage.getItem(key);
  return /^#[0-9a-f]{6}$/i.test(value || "") ? value : null;
}

function getStoredFontSize() {
  const value = Number(localStorage.getItem(LOCAL_SETTINGS_STORAGE_KEYS.fontSize));
  return Number.isInteger(value) && value >= 12 && value <= 24 ? value : null;
}

function getStoredThemePreset() {
  const value = localStorage.getItem(LOCAL_THEME_PRESET_STORAGE_KEY);
  return LOCAL_THEME_PRESETS.some((preset) => preset.id === value) ? value : "default";
}

const settingsItems = [
  "Security",
  "General",
  "Firm Details",
  "Updates",
  "Data Explorer",
  "Prints",
];

const navigation = [
  {
    label: "Inventory",
    icon: "inventory",
    items: [
      { label: "Sale" },
      { label: "Purchase" },
      { label: "Orders", items: ["To Supplier", "From Customer", "Order Import"] },
      { label: "GST Tools", items: ["Invoice / E-Way Bill", "GST Manager"] },
      {
        label: "Returns",
        items: ["Sale Return", "Purchase Return", "Stock Adjustment", "Replacement"],
      },
      {
        label: "Expiry / Damage",
        items: ["Expiry / Damages In", "Expiry / Damages Out", "ED Stock Adj", "ED Stock"],
      },
      { label: "Tracing", items: ["Location Stock Removal", "Claims", "Dispatch"] },
    ],
  },
  {
    label: "Accounts",
    icon: "accounts",
    items: [
      "Customers",
      "Suppliers",
      "Invoices",
      "Receipts",
      "Payments",
      "Vouchers",
      {
        label: "Banking",
        items: [
          "Cheque Print",
          "Bank Manager",
          "Cheque Return",
          "Bank Reconciliation",
          "Cheque Book",
          "Cheques Deposit Slip",
          "Denomination",
        ],
      },
      "Fast Receipts",
      "Daybook",
      "Tally Posting",
      "Payment Return",
      "Zooming",
    ],
  },
  {
    label: "Reports",
    icon: "reports",
    items: ["Customer Report", "Supplier Report"],
  },
  {
    label: "Masters",
    icon: "masters",
    items: [
      "Stock",
      "Items",
      "Customers/Suppliers",
      "Doctors",
      "Sales Men",
      "Areas",
      "Accounts",
      "Account Sub Groups",
      "Account Groups",
      "Companies",
      "Company Groups",
      "Customer Banks",
      "Drug Formula",
      "Import Softwares",
      "Items Category",
      "Discount Ceiling",
      "Offers",
      "Transport",
    ],
  },
  {
    label: "Tools",
    icon: "tools",
    items: [
      "Backup",
      "WhatsApp/Mail",
      "Shortage Book",
      "Contacts",
      {
        label: "Management",
        items: [
          "Letter Writing",
          "Attendance",
          "Diary",
          "Envelope Print",
          "Bulk Update",
          "GST Slabs Update",
        ],
      },
      {
        label: "Misc",
        items: ["Clear QIT", "Verify Files", "Local Settings", "Cloud Bill"],
      },
    ],
  },
  {
    label: "Automation",
    icon: "automation",
    items: [
      "Invoice Export",
      "Profit Orders",
      "Reports/SMS/Mail/WhatsApp",
      "GST Number Verify",
      "Post Card",
      "Restart/Close Weblink",
      "Chrome Driver Download",
    ],
  },
];

const navigationIcons = {
  inventory: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v8.5M8 5.3l8 4.5" />
    </>
  ),
  accounts: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.5a3.5 3.5 0 0 1 0 6.8M17 14a5.5 5.5 0 0 1 4.5 5.4" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V4M4 20h17" />
      <path d="M8 16v-4M13 16V8M18 16v-7" />
    </>
  ),
  masters: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="14" y="4" width="6" height="7" rx="1" />
      <rect x="4" y="14" width="7" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </>
  ),
  tools: (
    <>
      <path d="M14.5 6.5a5 5 0 0 0-6.7 6.7L3 18l3 3 4.8-4.8a5 5 0 0 0 6.7-6.7l-3.1 3.1-3-3 3.1-3.1Z" />
      <path d="m16 4 4 4" />
    </>
  ),
  automation: <path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z" />,
};

export default function Home() {
  const [userName] = useState(
    () => localStorage.getItem(USER_STORAGE_KEY) || "Guest",
  );
  const [greeting] = useState(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  });
  const [isDarkMode, setIsDarkMode] = useState(
    () => localStorage.getItem("stockwise-theme") === "dark",
  );
  const [openSection, setOpenSection] = useState(null);
  const [openSubmenu, setOpenSubmenu] = useState(null);
  const [isMainNavOpen, setIsMainNavOpen] = useState(false);
  const [activeView, setActiveView] = useState("dashboard");
  const [localSettings, setLocalSettings] = useState(() => ({
    pageBackground: getStoredColorSetting(LOCAL_SETTINGS_STORAGE_KEYS.pageBackground),
    screenBackground: getStoredColorSetting(LOCAL_SETTINGS_STORAGE_KEYS.screenBackground),
    textColor: getStoredColorSetting(LOCAL_SETTINGS_STORAGE_KEYS.textColor),
    textBackground: getStoredColorSetting(LOCAL_SETTINGS_STORAGE_KEYS.textBackground),
    fontSize: getStoredFontSize(),
  }));
  const [selectedLocalTheme, setSelectedLocalTheme] = useState(getStoredThemePreset);
  const [itemsWindow, setItemsWindow] = useState(null);
  const [masterWindows, setMasterWindows] = useState({});
  const [reportWindows, setReportWindows] = useState({});
  const [accountWindow, setAccountWindow] = useState(null);
  const [firmDetailsWindow, setFirmDetailsWindow] = useState(null);
  const [transactionWindows, setTransactionWindows] = useState([]);
  const [activeTransactionWindow, setActiveTransactionWindow] = useState(null);
  const [transactionPage, setTransactionPage] = useState(0);
  const [accountSummary, setAccountSummary] = useState({
    counts: { customers: 0, suppliers: 0 },
    recentAccounts: [],
  });
  const [accountSummaryLoading, setAccountSummaryLoading] = useState(true);
  const [accountSummaryError, setAccountSummaryError] = useState("");
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false);
  const [activeSetting, setActiveSetting] = useState("");
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const settingsMenuRef = useRef(null);
  const transactionWindowSequence = useRef(0);
  const transactionZIndex = useRef(3);
  const navigate = useNavigate();
  const transactionPageSize = 4;

  const openItemsWindow = () => {
    transactionZIndex.current += 1;
    setItemsWindow((current) => {
      if (current) {
        return { ...current, minimized: false, zIndex: transactionZIndex.current };
      }

      const width = Math.min(1088, window.innerWidth * 0.8);
      const height = Math.min(900, window.innerHeight - 130);
      return {
        minimized: false,
        maximized: false,
        left: Math.max(16, (window.innerWidth - width) / 2),
        top: Math.max(88, Math.min(100, window.innerHeight - height - 16)),
        width,
        height,
        zIndex: transactionZIndex.current,
      };
    });
    setActiveView("items");
  };

  const minimizeItemsWindow = () => {
    setItemsWindow((current) => current && ({ ...current, minimized: true }));
    setActiveView("dashboard");
  };

  const toggleItemsWindowMaximized = () => {
    transactionZIndex.current += 1;
    setItemsWindow((current) => current && ({
      ...current,
      maximized: !current.maximized,
      zIndex: transactionZIndex.current,
    }));
    setActiveView("items");
  };

  const activateItemsWindow = () => {
    transactionZIndex.current += 1;
    setItemsWindow((current) => current && ({
      ...current,
      minimized: false,
      zIndex: transactionZIndex.current,
    }));
    setActiveView("items");
  };

  const closeItemsWindow = () => {
    setItemsWindow(null);
    setActiveView("dashboard");
  };

  const openMasterWindow = (masterName) => {
    transactionZIndex.current += 1;
    setMasterWindows((currentWindows) => {
      const current = currentWindows[masterName];
      if (current) {
        return {
          ...currentWindows,
          [masterName]: { ...current, minimized: false, zIndex: transactionZIndex.current },
        };
      }

      const width = Math.min(900, Math.max(520, window.innerWidth * 0.65), window.innerWidth - 32);
      const height = Math.min(700, Math.max(240, window.innerHeight - 130));
      return {
        ...currentWindows,
        [masterName]: {
          minimized: false,
          maximized: false,
          left: Math.max(16, (window.innerWidth - width) / 2),
          top: Math.max(72, Math.min(120, window.innerHeight - height - 16)),
          width,
          height,
          zIndex: transactionZIndex.current,
        },
      };
    });
    setActiveView(`master:${masterName}`);
  };

  const minimizeMasterWindow = (masterName) => {
    setMasterWindows((current) => ({
      ...current,
      [masterName]: { ...current[masterName], minimized: true },
    }));
    setActiveView("dashboard");
  };

  const toggleMasterWindowMaximized = (masterName) => {
    transactionZIndex.current += 1;
    setMasterWindows((current) => ({
      ...current,
      [masterName]: {
        ...current[masterName],
        maximized: !current[masterName].maximized,
        zIndex: transactionZIndex.current,
      },
    }));
    setActiveView(`master:${masterName}`);
  };

  const activateMasterWindow = (masterName) => {
    transactionZIndex.current += 1;
    setMasterWindows((current) => ({
      ...current,
      [masterName]: {
        ...current[masterName],
        minimized: false,
        zIndex: transactionZIndex.current,
      },
    }));
    setActiveView(`master:${masterName}`);
  };

  const closeMasterWindow = (masterName) => {
    setMasterWindows((current) => {
      const remainingWindows = { ...current };
      delete remainingWindows[masterName];
      return remainingWindows;
    });
    setActiveView("dashboard");
  };

  const openAccountReport = (type) => {
    transactionZIndex.current += 1;
    setReportWindows((currentWindows) => {
      const current = currentWindows[type];
      if (current) {
        return {
          ...currentWindows,
          [type]: { ...current, minimized: false, zIndex: transactionZIndex.current },
        };
      }

      const width = Math.min(1280, Math.max(360, window.innerWidth * 0.9), window.innerWidth - 32);
      const height = Math.min(820, Math.max(360, window.innerHeight - 150), window.innerHeight - 120);
      return {
        ...currentWindows,
        [type]: {
          minimized: false,
          maximized: false,
          left: Math.max(16, (window.innerWidth - width) / 2),
          top: Math.max(72, Math.min(110, window.innerHeight - height - 16)),
          width,
          height,
          zIndex: transactionZIndex.current,
        },
      };
    });
    setActiveView(`account-report:${type}`);
  };

  const minimizeAccountReport = (type) => {
    setReportWindows((current) => ({
      ...current,
      [type]: { ...current[type], minimized: true },
    }));
    setActiveView("dashboard");
  };

  const toggleAccountReportMaximized = (type) => {
    transactionZIndex.current += 1;
    setReportWindows((current) => ({
      ...current,
      [type]: {
        ...current[type],
        maximized: !current[type].maximized,
        zIndex: transactionZIndex.current,
      },
    }));
    setActiveView(`account-report:${type}`);
  };

  const activateAccountReport = (type) => {
    transactionZIndex.current += 1;
    setReportWindows((current) => ({
      ...current,
      [type]: {
        ...current[type],
        minimized: false,
        zIndex: transactionZIndex.current,
      },
    }));
    setActiveView(`account-report:${type}`);
  };

  const closeAccountReport = (type) => {
    setReportWindows((current) => {
      const remainingWindows = { ...current };
      delete remainingWindows[type];
      return remainingWindows;
    });
    setActiveView("dashboard");
  };

  useEffect(() => {
    const lastPage = Math.max(0, Math.ceil(transactionWindows.length / transactionPageSize) - 1);
    setTransactionPage((page) => Math.min(page, lastPage));
  }, [transactionWindows.length]);

  const loadAccountSummary = useCallback(async () => {
    setAccountSummaryLoading(true);
    setAccountSummaryError("");
    try {
      const response = await fetch(apiUrl("/api/accounts/summary"));
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.toLowerCase().includes("application/json")) {
        throw new Error(`Account summary API returned a non-JSON response (HTTP ${response.status}).`);
      }
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to load customer/supplier summary.");
      }
      if (
        !data.counts ||
        !Number.isFinite(Number(data.counts.customers)) ||
        !Number.isFinite(Number(data.counts.suppliers)) ||
        !Array.isArray(data.recentAccounts)
      ) {
        throw new Error("The account summary API returned invalid data.");
      }
      setAccountSummary({
        counts: {
          customers: Number(data.counts.customers),
          suppliers: Number(data.counts.suppliers),
        },
        recentAccounts: data.recentAccounts,
      });
    } catch (loadError) {
      setAccountSummaryError(loadError.message || "Unable to load customer/supplier summary.");
    } finally {
      setAccountSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccountSummary();
  }, [loadAccountSummary]);

  useEffect(() => {
    Object.entries(localSettings).forEach(([setting, value]) => {
      const storageKey = LOCAL_SETTINGS_STORAGE_KEYS[setting];
      if (value === null) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, String(value));
      }
    });
  }, [localSettings]);

  useEffect(() => {
    localStorage.setItem(LOCAL_THEME_PRESET_STORAGE_KEY, selectedLocalTheme);
  }, [selectedLocalTheme]);

  useEffect(() => {
    if (localSettings.fontSize === null) return undefined;
    const root = document.documentElement;
    const previousFontSize = root.style.fontSize;
    root.style.fontSize = `${localSettings.fontSize}px`;
    return () => {
      root.style.fontSize = previousFontSize;
    };
  }, [localSettings.fontSize]);

  const initials = userName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) {
        setIsProfileMenuOpen(false);
      }
      if (!settingsMenuRef.current?.contains(event.target)) {
        setIsSettingsMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsProfileMenuOpen(false);
        setIsSettingsMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const toggleTheme = () => {
    const nextIsDarkMode = !isDarkMode;
    localStorage.setItem("stockwise-theme", nextIsDarkMode ? "dark" : "light");
    setIsDarkMode(nextIsDarkMode);
  };

  const openFirmDetails = () => {
    transactionZIndex.current += 1;
    const width = Math.min(900, window.innerWidth * 0.86, window.innerWidth - 32);
    const height = Math.min(700, Math.max(240, window.innerHeight - 112));
    setFirmDetailsWindow((current) => ({
      ...current,
      minimized: false,
      maximized: current?.maximized || false,
      left: current?.left ?? Math.max(16, (window.innerWidth - width) / 2),
      top: current?.top ?? Math.max(72, Math.min(96, window.innerHeight - height - 16)),
      width: current?.width ?? width,
      height: current?.height ?? height,
      zIndex: transactionZIndex.current,
    }));
    setIsSettingsMenuOpen(false);
  };

  const minimizeFirmDetails = () => {
    setFirmDetailsWindow((current) => current && ({ ...current, minimized: true }));
  };

  const toggleFirmDetailsMaximized = () => {
    transactionZIndex.current += 1;
    setFirmDetailsWindow((current) => current && ({
      ...current,
      maximized: !current.maximized,
      zIndex: transactionZIndex.current,
    }));
  };

  const activateFirmDetails = () => {
    transactionZIndex.current += 1;
    setFirmDetailsWindow((current) => current && ({
      ...current,
      minimized: false,
      zIndex: transactionZIndex.current,
    }));
  };

  const toggleSection = (sectionLabel) => {
    setOpenSection((currentSection) =>
      currentSection === sectionLabel ? null : sectionLabel,
    );
    setOpenSubmenu(null);
  };

  const toggleSubmenu = (submenuId) => {
    setOpenSubmenu((currentSubmenu) =>
      currentSubmenu === submenuId ? null : submenuId,
    );
  };

  const closeMenus = () => {
    setOpenSection(null);
    setOpenSubmenu(null);
    setIsMainNavOpen(false);
  };

  const getTransactionScreenNumber = (targetWindow) => (
    transactionWindows
      .filter((window) => window.type === targetWindow.type)
      .findIndex((window) => window.id === targetWindow.id) + 1
  );

  const openAccountWindow = () => {
    if (accountWindow) {
      transactionZIndex.current += 1;
      setAccountWindow({
        ...accountWindow,
        minimized: false,
        zIndex: transactionZIndex.current,
      });
    } else {
      const width = Math.min(900, Math.max(520, window.innerWidth * 0.5), window.innerWidth - 32);
      const height = Math.min(660, Math.max(400, window.innerHeight - 190), window.innerHeight - 150);
      transactionZIndex.current += 1;
      setAccountWindow({
        minimized: false,
        maximized: false,
        left: Math.max(16, (window.innerWidth - width) / 2),
        top: Math.max(88, Math.min(132, window.innerHeight - height - 16)),
        width,
        height,
        zIndex: transactionZIndex.current,
        returnView: activeView,
      });
    }
    setActiveView("customer-suppliers");
  };

  const accountReturnView = () => (
    accountWindow?.returnView === "transactions" &&
    transactionWindows.some((transactionWindow) => !transactionWindow.minimized)
      ? "transactions"
      : accountWindow?.returnView || "dashboard"
  );

  const minimizeAccountWindow = () => {
    setAccountWindow((current) => current && { ...current, minimized: true });
    setActiveView(accountReturnView());
  };

  const closeAccountWindow = () => {
    setAccountWindow(null);
    setActiveView(accountReturnView());
  };

  const toggleAccountWindowMaximized = () => {
    transactionZIndex.current += 1;
    setAccountWindow((current) => current && ({
      ...current,
      maximized: !current.maximized,
      zIndex: transactionZIndex.current,
    }));
    setActiveView("customer-suppliers");
  };

  const activateAccountWindow = () => {
    transactionZIndex.current += 1;
    setAccountWindow((current) => current && ({
      ...current,
      minimized: false,
      zIndex: transactionZIndex.current,
    }));
    setActiveView("customer-suppliers");
  };

  const openTransactionWindow = (type) => {
    transactionWindowSequence.current += 1;
    const id = `${type}-${transactionWindowSequence.current}`;
    const offset = (transactionWindows.length % 8) * 28;
    const width = Math.min(1088, window.innerWidth * 0.8);
    const height = Math.min(900, window.innerHeight - 130);
    const left = Math.max(16, Math.min((window.innerWidth - width) / 2 + offset, window.innerWidth - width - 16));
    const top = Math.max(88, Math.min(100 + offset, window.innerHeight - height - 16));
    transactionZIndex.current += 1;
    setTransactionWindows((current) => [
      ...current,
      {
        id,
        type,
        minimized: false,
        maximized: false,
        left,
        top,
        width,
        height,
        zIndex: transactionZIndex.current,
      },
    ]);
    setActiveTransactionWindow(id);
    setTransactionPage(Math.floor(transactionWindows.length / transactionPageSize));
    setActiveView("transactions");
  };

  const activateTransactionWindow = (id) => {
    transactionZIndex.current += 1;
    setTransactionWindows((current) => current.map((window) => (
      window.id === id
        ? { ...window, minimized: false, zIndex: transactionZIndex.current }
        : window
    )));
    setActiveTransactionWindow(id);
    const windowIndex = transactionWindows.findIndex((window) => window.id === id);
    if (windowIndex >= 0) setTransactionPage(Math.floor(windowIndex / transactionPageSize));
    setActiveView("transactions");
  };

  const updateTransactionWindow = (id, changes) => {
    setTransactionWindows((current) => current.map((window) => (
      window.id === id ? { ...window, ...changes } : window
    )));
  };

  const minimizeTransactionWindow = (id) => {
    setTransactionWindows((current) => current.map((window) => (
      window.id === id ? { ...window, minimized: true } : window
    )));
    if (activeTransactionWindow === id) {
      const nextWindow = transactionWindows.find((window) => window.id !== id && !window.minimized);
      setActiveTransactionWindow(nextWindow?.id || null);
      const nextWindowIndex = transactionWindows.findIndex((window) => window.id === nextWindow?.id);
      if (nextWindowIndex >= 0) setTransactionPage(Math.floor(nextWindowIndex / transactionPageSize));
      if (!nextWindow) setActiveView("dashboard");
    }
  };

  const closeTransactionWindow = (id) => {
    const remaining = transactionWindows.filter((window) => window.id !== id);
    setTransactionWindows(remaining);
    if (activeTransactionWindow === id) {
      const nextWindow = remaining.find((window) => !window.minimized);
      setActiveTransactionWindow(nextWindow?.id || null);
      const nextWindowIndex = remaining.findIndex((window) => window.id === nextWindow?.id);
      if (nextWindowIndex >= 0) setTransactionPage(Math.floor(nextWindowIndex / transactionPageSize));
      if (!nextWindow) setActiveView("dashboard");
    }
  };

  const toggleTransactionMaximized = (id) => {
    transactionZIndex.current += 1;
    setTransactionWindows((current) => current.map((window) => (
      window.id === id
        ? { ...window, maximized: !window.maximized, zIndex: transactionZIndex.current }
        : window
    )));
    setActiveTransactionWindow(id);
    setActiveView("transactions");
  };

  const handleNavigationItem = (label) => {
    const transactionViews = {
      Sale: "sale",
      Purchase: "purchase",
      "Sale Return": "saleReturn",
      "Purchase Return": "purchaseReturn",
    };
    if (label === "Customers/Suppliers") {
      openAccountWindow();
    } else if (label === "Items") {
      openItemsWindow();
    } else if (masterConfigs[label]) {
      openMasterWindow(label);
    } else if (transactionViews[label]) {
      openTransactionWindow(transactionViews[label]);
    } else if (label === "Local Settings") {
      setActiveView("local-settings");
    } else if (label === "Customer Report") {
      openAccountReport("customer");
    } else if (label === "Supplier Report") {
      openAccountReport("supplier");
    }
    closeMenus();
  };

  const updateLocalSetting = (setting, value) => {
    setLocalSettings((current) => ({ ...current, [setting]: value }));
  };

  const resetLocalSettings = () => {
    setLocalSettings({
      pageBackground: null,
      screenBackground: null,
      textColor: null,
      textBackground: null,
      fontSize: null,
    });
    setSelectedLocalTheme("default");
  };

  const selectLocalTheme = (themeId) => {
    const preset = LOCAL_THEME_PRESETS.find((theme) => theme.id === themeId);
    if (!preset) return;
    setSelectedLocalTheme(preset.id);
    if (preset.colors) {
      setLocalSettings((current) => ({ ...current, ...preset.colors }));
    } else {
      setLocalSettings((current) => ({
        ...current,
        pageBackground: null,
        screenBackground: null,
        textColor: null,
        textBackground: null,
      }));
    }
    if (preset.mode) {
      const isDark = preset.mode === "dark";
      localStorage.setItem("stockwise-theme", isDark ? "dark" : "light");
      setIsDarkMode(isDark);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(USER_STORAGE_KEY);
    navigate("/");
  };

  return (
    <main
      className="home-page"
      data-theme={isDarkMode ? "dark" : "light"}
      data-local-screen-background={localSettings.screenBackground ? "custom" : undefined}
      data-local-text-color={localSettings.textColor ? "custom" : undefined}
      data-local-text-background={localSettings.textBackground ? "custom" : undefined}
      style={{
        "--local-page-background": localSettings.pageBackground || undefined,
        "--local-screen-background": localSettings.screenBackground || undefined,
        "--local-text-color": localSettings.textColor || undefined,
        "--local-text-background": localSettings.textBackground || undefined,
      }}
    >
      <header className="topbar print:hidden">
        <div className="settings-menu-container relative mr-4 flex shrink-0 items-center gap-3" ref={settingsMenuRef}>
          <button
            className="grid h-9 w-9 shrink-0 place-content-center gap-[5px] rounded-md border border-[#e5ece8] bg-white hover:bg-[#f1f7f4] dark:border-[#38483f] dark:bg-[#1a241f] dark:hover:bg-[#26372e]"
            type="button"
            aria-label="Toggle settings menu"
            aria-expanded={isSettingsMenuOpen}
            aria-controls="settings-menu"
            onClick={() => setIsSettingsMenuOpen((isOpen) => !isOpen)}
          >
            <span className="block h-[2px] w-[17px] rounded bg-[#485650] dark:bg-[#c1cec6]" />
            <span className="block h-[2px] w-[17px] rounded bg-[#485650] dark:bg-[#c1cec6]" />
            <span className="block h-[2px] w-[17px] rounded bg-[#485650] dark:bg-[#c1cec6]" />
          </button>
          {isSettingsMenuOpen && (
            <div
              className="absolute left-0 top-[calc(100%+18px)] z-20 w-[min(250px,calc(100vw-2rem))] rounded-xl border border-[#e7eeea] bg-white p-2 shadow-[0_12px_30px_rgba(25,49,39,0.12)] dark:border-[#2a3931] dark:bg-[#1a241f] dark:shadow-[0_12px_30px_rgba(0,0,0,0.3)]"
              id="settings-menu"
              aria-label="Settings"
            >
              <h2 className="m-0 border-b border-[#edf1ef] px-3 py-2 text-[11px] font-bold uppercase tracking-[1.1px] text-[#78857f] dark:border-[#2a3931] dark:text-[#9eada4]">
                Settings
              </h2>
              <nav className="mt-1 grid gap-1" aria-label="Settings menu">
                {settingsItems.map((setting) => (
                  <button
                    className={`rounded-md px-3 py-[10px] text-left text-[13px] text-[#485650] hover:bg-[#f1f7f4] hover:text-[#1d7653] dark:text-[#c1cec6] dark:hover:bg-[#26372e] dark:hover:text-[#8bd1ac] ${
                      activeSetting === setting
                        ? "bg-[#f1f7f4] font-semibold text-[#1d7653] dark:bg-[#26372e] dark:text-[#8bd1ac]"
                        : ""
                    }`}
                    type="button"
                    key={setting}
                    onClick={() => {
                      setActiveSetting(setting);
                      if (setting === "Firm Details") openFirmDetails();
                    }}
                  >
                    {setting}
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>
        <a
          className="brand"
          href="/home"
          aria-label="Stockwise home"
          onClick={(event) => {
            event.preventDefault();
            setActiveView("dashboard");
          }}
        >
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>stockwise</span>
        </a>

        <button
          className="main-nav-toggle"
          type="button"
          aria-label={isMainNavOpen ? "Close main menu" : "Open main menu"}
          aria-expanded={isMainNavOpen}
          aria-controls="primary-navigation"
          onClick={() => setIsMainNavOpen((isOpen) => !isOpen)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav
          id="primary-navigation"
          className={`main-nav${isMainNavOpen ? " main-nav-open" : ""}`}
          aria-label="Main navigation"
        >
          {navigation.map((section) => (
            <details
              className="nav-dropdown"
              key={section.label}
              open={openSection === section.label}
            >
              <summary onClick={(event) => {
                event.preventDefault();
                toggleSection(section.label);
              }}>
                <svg
                  className="nav-section-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  {navigationIcons[section.icon]}
                </svg>
                {section.label}
                <span className="nav-chevron" aria-hidden="true" />
              </summary>
              <div
                className={`dropdown-menu${section.label === "Masters" ? " dropdown-menu-scrollable" : ""}`}
              >
                {section.items.map((item) => {
                  if (typeof item === "string") {
                    return (
                      <a href="#" key={item} onClick={(event) => {
                        event.preventDefault();
                        handleNavigationItem(item);
                      }}>
                        {item}
                      </a>
                    );
                  }

                  if (!item.items) {
                    return (
                      <a href="#" key={item.label} onClick={(event) => {
                        event.preventDefault();
                        handleNavigationItem(item.label);
                      }}>
                        {item.label}
                      </a>
                    );
                  }

                  return (
                    <details
                      className="submenu-dropdown"
                      key={item.label}
                      open={openSubmenu === `${section.label}:${item.label}`}
                    >
                      <summary onClick={(event) => {
                        event.preventDefault();
                        toggleSubmenu(`${section.label}:${item.label}`);
                      }}>
                        {item.label}
                        <span className="submenu-chevron" aria-hidden="true" />
                      </summary>
                      <div className="submenu-menu">
                        {item.items.map((subitem) => (
                          <a
                            href="#"
                            key={subitem}
                            onClick={(event) => {
                              event.preventDefault();
                              handleNavigationItem(subitem);
                            }}
                          >
                            {subitem}
                          </a>
                        ))}
                      </div>
                    </details>
                  );
                })}
              </div>
            </details>
          ))}
        </nav>

        <div className="header-actions">
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDarkMode ? "light" : "dark"} mode`}
            title={`Switch to ${isDarkMode ? "light" : "dark"} mode`}
          >
            <span aria-hidden="true">{isDarkMode ? "☀" : "☾"}</span>
          </button>
          <div className="profile-menu-container" ref={profileMenuRef}>
            <button
              className="profile-button"
              type="button"
              aria-label="Account menu"
              aria-expanded={isProfileMenuOpen}
              onClick={() => setIsProfileMenuOpen((isOpen) => !isOpen)}
            >
              <span className="profile-avatar">{initials}</span>
              <span className="profile-name">{userName}</span>
              <span className="nav-chevron" aria-hidden="true" />
            </button>
            {isProfileMenuOpen && (
              <div className="profile-dropdown">
                <span className="profile-dropdown-name">{userName}</span>
                <button type="button" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {activeView === "transactions" ? (
        <div className="transaction-workspace">
          <div className="transaction-tabs print:hidden" aria-label="Open transaction screens">
            <button
              type="button"
              className="transaction-page-button"
              aria-label="Previous transaction screens"
              disabled={transactionPage === 0}
              onClick={() => setTransactionPage((page) => Math.max(0, page - 1))}
            >
              ‹
            </button>
            {transactionWindows
              .slice(transactionPage * transactionPageSize, (transactionPage + 1) * transactionPageSize)
              .map((window) => (
                <button
                  type="button"
                  key={window.id}
                  className={`transaction-tab ${activeTransactionWindow === window.id ? "is-active" : ""} ${window.minimized ? "is-minimized" : ""}`}
                  aria-current={activeTransactionWindow === window.id ? "page" : undefined}
                  onClick={() => activateTransactionWindow(window.id)}
                >
                  {window.type === "saleReturn" ? "Sale Return" : window.type === "purchaseReturn" ? "Purchase Return" : window.type[0].toUpperCase() + window.type.slice(1)}
                  <span>{getTransactionScreenNumber(window)}</span>
                </button>
              ))}
            <button
              type="button"
              className="transaction-page-button"
              aria-label="Next transaction screens"
              disabled={(transactionPage + 1) * transactionPageSize >= transactionWindows.length}
              onClick={() => setTransactionPage((page) => page + 1)}
            >
              ›
            </button>
          </div>
        </div>
      ) : activeView === "local-settings" ? (
        <section className="local-settings-screen" aria-labelledby="local-settings-title">
          <header className="local-settings-heading">
            <div>
              <p className="eyebrow">TOOLS / MISC</p>
              <h1 id="local-settings-title">Local Settings</h1>
              <p>Customize colors and text size across this app on this device.</p>
            </div>
          </header>
          <div className="local-settings-card">
            <section className="local-settings-themes" aria-labelledby="local-settings-themes-title">
              <div className="local-settings-section-heading">
                <h2 id="local-settings-themes-title">Themes</h2>
                <p>Choose a preset or fine-tune its colors below.</p>
              </div>
              <div className="local-theme-options">
                {LOCAL_THEME_PRESETS.map((theme) => (
                  <button
                    className={`local-theme-option${selectedLocalTheme === theme.id ? " is-selected" : ""}`}
                    type="button"
                    key={theme.id}
                    aria-pressed={selectedLocalTheme === theme.id}
                    onClick={() => selectLocalTheme(theme.id)}
                  >
                    <span className="local-theme-swatch" style={{ background: theme.preview }} aria-hidden="true" />
                    <span>{theme.label}</span>
                  </button>
                ))}
              </div>
            </section>
            <div className="local-settings-options">
              {[
                {
                  key: "pageBackground",
                  label: "Page background",
                  description: "The overall application background.",
                  fallback: isDarkMode ? "#111815" : "#f7f9f8",
                },
                {
                  key: "screenBackground",
                  label: "Screen and panel background",
                  description: "Backgrounds for open screens, panels, and cards.",
                  fallback: isDarkMode ? "#1a241f" : "#ffffff",
                },
                {
                  key: "textColor",
                  label: "Text color",
                  description: "Text across the dashboard and open screens.",
                  fallback: isDarkMode ? "#e3ebe6" : "#17231f",
                },
                {
                  key: "textBackground",
                  label: "Text field background",
                  description: "Backgrounds for text inputs and selected text.",
                  fallback: isDarkMode ? "#1a241f" : "#ffffff",
                },
              ].map(({ key, label, description, fallback }) => (
                <label className="local-settings-option" key={key} htmlFor={`local-setting-${key}`}>
                  <span className="local-settings-option-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                  <input
                    id={`local-setting-${key}`}
                    type="color"
                    value={localSettings[key] || fallback}
                    onChange={(event) => updateLocalSetting(key, event.target.value)}
                  />
                </label>
              ))}
              <label className="local-settings-option" htmlFor="local-setting-font-size">
                <span className="local-settings-option-copy">
                  <strong>Font size</strong>
                  <small>Adjust the text scale across the app.</small>
                </span>
                <span className="local-settings-font-control">
                  <input
                    id="local-setting-font-size"
                    type="range"
                    min="12"
                    max="24"
                    step="1"
                    value={localSettings.fontSize || 16}
                    onChange={(event) => updateLocalSetting("fontSize", Number(event.target.value))}
                  />
                  <output htmlFor="local-setting-font-size">{localSettings.fontSize || 16}px</output>
                </span>
              </label>
            </div>
            <footer className="local-settings-footer">
              <p role="status">Settings are saved automatically on this device.</p>
              <button type="button" className="local-settings-reset" onClick={resetLocalSettings}>
                Reset to defaults
              </button>
            </footer>
          </div>
        </section>
      ) : (
      <>
      <section className="welcome-section">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>{greeting}, {userName}</h1>
          <p className="welcome-copy">Here&apos;s what&apos;s happening with your business today.</p>
        </div>
        <button className="primary-button" type="button">
          <span aria-hidden="true">+</span> Add new item
        </button>
      </section>

      <section className="dashboard-grid" aria-label="Business overview">
        <article className="overview-card">
          <p className="card-label">Stock value</p>
          <p className="card-value">$84,320</p>
          <p className="card-note"><span className="positive">↗ 8.2%</span> vs last month</p>
          <span className="card-icon value-icon" aria-hidden="true">$</span>
        </article>
        <article className="overview-card">
          <p className="card-label">Low stock items</p>
          <p className="card-value">18</p>
          <p className="card-note"><span className="attention">Needs attention</span></p>
          <span className="card-icon low-stock-icon" aria-hidden="true">!</span>
        </article>
        <article className="overview-card">
          <p className="card-label">Orders this month</p>
          <p className="card-value">356</p>
          <p className="card-note"><span className="positive">↗ 4.6%</span> vs last month</p>
          <span className="card-icon orders-icon" aria-hidden="true">⌁</span>
        </article>
      </section>

      <section className="activity-panel accounts-panel" aria-label="Customer and supplier summary">
        <div className="panel-heading accounts-panel-heading">
          <div>
            <h2>Recently added customers / suppliers</h2>
            <p>Latest 5 accounts, newest first</p>
          </div>
          <div className="account-summary-counts" aria-label="Account totals">
            <span><strong>{accountSummary.counts.customers}</strong> Customers</span>
            <span><strong>{accountSummary.counts.suppliers}</strong> Suppliers</span>
          </div>
        </div>
        {accountSummaryLoading ? (
          <p className="account-summary-status" role="status">Loading customer and supplier accounts...</p>
        ) : accountSummaryError ? (
          <p className="account-summary-status account-summary-error" role="alert">{accountSummaryError}</p>
        ) : accountSummary.recentAccounts.length > 0 ? (
          <div className="account-summary-table-wrap">
            <table className="account-summary-table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Name</th>
                  <th scope="col">Location</th>
                  <th scope="col">Phone</th>
                </tr>
              </thead>
              <tbody>
                {accountSummary.recentAccounts.map((recentAccount) => (
                  <tr key={recentAccount.id}>
                    <td>{recentAccount.showin === "both"
                      ? "Customer / Supplier"
                      : recentAccount.showin === "supplier" ? "Supplier" : "Customer"}</td>
                    <td>{recentAccount.name}</td>
                    <td>{[recentAccount.area, recentAccount.city, recentAccount.state].filter(Boolean).join(", ") || "—"}</td>
                    <td>{[recentAccount.phone, recentAccount.cell].filter(Boolean).join(" / ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="account-summary-status">No customers or suppliers have been added yet.</p>
        )}
      </section>
      </>
      )}
      {accountWindow && (
        <CustomerSuppliers
          minimized={accountWindow.minimized}
          maximized={accountWindow.maximized}
          isWorkspaceActive={activeView === "customer-suppliers"}
          geometry={accountWindow}
          onMinimize={minimizeAccountWindow}
          onMaximize={toggleAccountWindowMaximized}
          onClose={closeAccountWindow}
          onFocus={activateAccountWindow}
          onMove={(left, top) => setAccountWindow((current) => current && ({ ...current, left, top }))}
          onAccountsChanged={loadAccountSummary}
        />
      )}
      {itemsWindow && (
        <Items
          minimized={itemsWindow.minimized}
          maximized={itemsWindow.maximized}
          isWorkspaceActive={activeView === "items"}
          geometry={itemsWindow}
          onMinimize={minimizeItemsWindow}
          onMaximize={toggleItemsWindowMaximized}
          onClose={closeItemsWindow}
          onFocus={activateItemsWindow}
          onMove={(left, top) => setItemsWindow((current) => current && ({ ...current, left, top }))}
        />
      )}
      {Object.entries(masterWindows).map(([masterName, masterWindow]) => (
        <MasterEntry
          key={masterName}
          config={masterConfigs[masterName]}
          minimized={masterWindow.minimized}
          maximized={masterWindow.maximized}
          isWorkspaceActive={activeView === `master:${masterName}`}
          geometry={masterWindow}
          onMinimize={() => minimizeMasterWindow(masterName)}
          onMaximize={() => toggleMasterWindowMaximized(masterName)}
          onClose={() => closeMasterWindow(masterName)}
          onFocus={() => activateMasterWindow(masterName)}
          onMove={(left, top) => setMasterWindows((current) => ({
            ...current,
            [masterName]: { ...current[masterName], left, top },
          }))}
        />
      ))}
      {Object.entries(reportWindows).map(([reportType, reportWindow]) => (
        <AccountReport
          key={reportType}
          type={reportType}
          minimized={reportWindow.minimized}
          maximized={reportWindow.maximized}
          isWorkspaceActive={activeView === `account-report:${reportType}`}
          geometry={reportWindow}
          onMinimize={() => minimizeAccountReport(reportType)}
          onMaximize={() => toggleAccountReportMaximized(reportType)}
          onClose={() => closeAccountReport(reportType)}
          onFocus={() => activateAccountReport(reportType)}
          onMove={(left, top) => setReportWindows((current) => ({
            ...current,
            [reportType]: { ...current[reportType], left, top },
          }))}
        />
      ))}
      {firmDetailsWindow && (
        <FirmDetails
          minimized={firmDetailsWindow.minimized}
          maximized={firmDetailsWindow.maximized}
          geometry={firmDetailsWindow}
          onMinimize={minimizeFirmDetails}
          onMaximize={toggleFirmDetailsMaximized}
          onClose={() => setFirmDetailsWindow(null)}
          onFocus={activateFirmDetails}
          onMove={(left, top) => setFirmDetailsWindow((current) => current && ({ ...current, left, top }))}
        />
      )}
      {transactionWindows.map((window) => (
        <TransactionScreen
          key={window.id}
          windowId={window.id}
          type={window.type}
          minimized={window.minimized}
          maximized={window.maximized}
          isActive={activeTransactionWindow === window.id}
          isWorkspaceActive={activeView === "transactions"}
          geometry={window}
          onMinimize={() => minimizeTransactionWindow(window.id)}
          onMaximize={() => toggleTransactionMaximized(window.id)}
          onClose={() => closeTransactionWindow(window.id)}
          onNewWindow={openTransactionWindow}
          onFocus={() => activateTransactionWindow(window.id)}
          onMove={(left, top) => updateTransactionWindow(window.id, { left, top })}
          onResize={(width, height) => updateTransactionWindow(window.id, { width, height })}
        />
      ))}
      {(itemsWindow?.minimized || Object.values(masterWindows).some((window) => window.minimized) || Object.values(reportWindows).some((window) => window.minimized) || accountWindow?.minimized || firmDetailsWindow?.minimized || transactionWindows.some((window) => window.minimized)) && (
        <div className="transaction-dock print:hidden" aria-label="Minimized transaction screens">
          {itemsWindow?.minimized && (
            <button type="button" onClick={activateItemsWindow}>
              Restore Items
            </button>
          )}
          {Object.entries(masterWindows).filter(([, masterWindow]) => masterWindow.minimized).map(([masterName]) => (
            <button type="button" key={masterName} onClick={() => activateMasterWindow(masterName)}>
              Restore {masterName}
            </button>
          ))}
          {Object.entries(reportWindows).filter(([, reportWindow]) => reportWindow.minimized).map(([reportType]) => (
            <button type="button" key={reportType} onClick={() => activateAccountReport(reportType)}>
              Restore {reportType === "supplier" ? "Supplier" : "Customer"} Report
            </button>
          ))}
          {firmDetailsWindow?.minimized && (
            <button type="button" onClick={activateFirmDetails}>
              Restore Firm Details
            </button>
          )}
          {accountWindow?.minimized && (
            <button type="button" onClick={activateAccountWindow}>
              Restore Customers / Suppliers
            </button>
          )}
          {transactionWindows.filter((window) => window.minimized).map((window) => (
            <button
              type="button"
              key={window.id}
              onClick={() => activateTransactionWindow(window.id)}
            >
              Restore {window.type === "saleReturn" ? "Sale Return" : window.type === "purchaseReturn" ? "Purchase Return" : window.type[0].toUpperCase() + window.type.slice(1)} {getTransactionScreenNumber(window)}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
