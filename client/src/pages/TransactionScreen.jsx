import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "../api";

const API_URL = apiUrl("/api/transactions");
const TRANSACTION_TYPES = {
  sale: { title: "Sale", accountType: "customer", hasImport: false },
  purchase: { title: "Purchase", accountType: "supplier", hasImport: true },
  saleReturn: { title: "Sale Return", accountType: "customer", hasImport: false },
  purchaseReturn: { title: "Purchase Return", accountType: "supplier", hasImport: true },
};
const card = "rounded-[11px] border border-[#e9efec] bg-white p-5 shadow-[0_2px_6px_rgba(27,49,39,0.03)] dark:border-[#2a3931] dark:bg-[#1a241f] max-[520px]:p-[13px]";
const button = "min-h-9 rounded-md border border-[#dfe7e2] bg-white px-[14px] text-xs font-semibold text-[#435149] hover:border-[#a9cdb9] hover:bg-[#f3f8f5] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#38483f] dark:bg-[#1a241f] dark:text-[#d3ded7] dark:hover:bg-[#26372e]";
const primaryButton = "border-[#23815c] bg-[#23815c] !text-white hover:border-[#1d704f] hover:bg-[#1d704f] dark:border-[#23815c] dark:bg-[#23815c]";
const input = "h-9 w-full min-w-0 rounded-md border border-[#dfe7e2] bg-white px-[9px] text-xs text-[#27372f] outline-none focus:border-[#3a9a70] focus:ring-[3px] focus:ring-[#3a9a70]/[0.12] read-only:bg-[#f7f9f8] read-only:text-[#69766f] disabled:bg-[#f7f9f8] dark:border-[#38483f] dark:bg-[#1a241f] dark:text-[#d3ded7] dark:read-only:bg-[#222f28] dark:disabled:bg-[#222f28] print:border-0 print:bg-transparent print:text-black";
const fieldLabel = "text-xs font-semibold text-[#536159] dark:text-[#b2c0b7]";
const tableHeader = "border-b border-[#edf1ef] bg-[#f7f9f8] px-[7px] py-[7px] text-left text-[10px] font-semibold uppercase tracking-[0.35px] text-[#728078] dark:border-[#2a3931] dark:bg-[#222f28] dark:text-[#9eada4]";
const tableCell = "min-w-[78px] whitespace-nowrap border-b border-[#edf1ef] p-[7px] dark:border-[#2a3931]";
const defaultItemPageSize = 5;
const purchaseItemPageSize = 8;
const recordPageSize = 2;

function emptyLine() {
  return {
    itemCode: "",
    itemName: "",
    price: 0,
    qty: 0,
    free: 0,
    expYear: "",
    expMonth: "",
    amount: 0,
  };
}

function emptyTransaction(numbers = {}) {
  return {
    id: null,
    accountCode: "",
    name: "",
    doorNo: "",
    street: "",
    area: "",
    city: "",
    phone: "",
    cell: "",
    mailId: "",
    billType: "cash",
    invoiceNo: numbers.invoiceNo || "",
    feedNo: numbers.feedNo || "",
    discountPercent: 0,
    discountAmount: 0,
    schemeAmount: 0,
    cgst: 0,
    sgst: 0,
    lines: [emptyLine()],
  };
}

async function readApiResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(
      `Transactions API returned a non-JSON response (HTTP ${response.status}). Check that the backend is running on port 5000.`,
    );
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Request failed (HTTP ${response.status}).`);
  }
  return data;
}

function numericValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function lineAmount(line) {
  return Number((numericValue(line.price) * numericValue(line.qty)).toFixed(2));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (quoted) throw new Error("The CSV file has an unclosed quoted field.");
  if (rows.length < 2) throw new Error("The CSV file must contain a header and at least one item row.");

  const headers = rows[0].map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const column = (...names) => headers.findIndex((header) => names.includes(header));
  const columns = {
    itemCode: column("itemcode", "code", "productcode"),
    itemName: column("itemname", "name", "productname"),
    price: column("price", "rate"),
    qty: column("qty", "quantity"),
    free: column("free", "freeqty"),
    expYear: column("expyear", "expiryyear", "year"),
    expMonth: column("expmonth", "expirymonth", "month"),
    amount: column("amount", "lineamount"),
  };
  if (columns.itemCode < 0 && columns.itemName < 0) {
    throw new Error("The CSV needs an itemCode or itemName column.");
  }

  return rows.slice(1).map((cells) => {
    const value = (key) => columns[key] < 0 ? "" : cells[columns[key]] || "";
    const line = {
      ...emptyLine(),
      itemCode: value("itemCode"),
      itemName: value("itemName"),
      price: numericValue(value("price")),
      qty: numericValue(value("qty")),
      free: numericValue(value("free")),
      expYear: value("expYear"),
      expMonth: value("expMonth"),
    };
    line.amount = columns.amount < 0 ? lineAmount(line) : numericValue(value("amount"));
    return line;
  }).filter((line) => line.itemCode || line.itemName);
}

export default function TransactionScreen({
  type,
  windowId,
  minimized,
  maximized,
  isActive,
  isWorkspaceActive,
  geometry,
  onMinimize,
  onMaximize,
  onClose,
  onNewWindow,
  onFocus,
  onMove,
  onResize,
}) {
  const config = TRANSACTION_TYPES[type];
  const isPurchaseScreen = type === "purchase";
  const itemPageSize = isPurchaseScreen ? purchaseItemPageSize : defaultItemPageSize;
  const isSaleScreen = type === "sale" || type === "saleReturn" || type === "purchase";
  const screenKey = `${type}-${windowId}`;
  const [accounts, setAccounts] = useState([]);
  const [items, setItems] = useState([]);
  const [transaction, setTransaction] = useState(() => emptyTransaction());
  const [transactions, setTransactions] = useState([]);
  const [isAccountPickerOpen, setIsAccountPickerOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountPickerAccounts, setAccountPickerAccounts] = useState([]);
  const [accountPickerLoading, setAccountPickerLoading] = useState(false);
  const [accountPickerError, setAccountPickerError] = useState("");
  const [itemColumnWidths, setItemColumnWidths] = useState([130, 220, 90, 75, 75, 85, 95, 100, 56]);
  const [itemPage, setItemPage] = useState(0);
  const [recordPage, setRecordPage] = useState(0);
  const [search, setSearch] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [mode, setMode] = useState("add");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isSupplierScreen = config.accountType === "supplier";
  const fileInputRef = useRef(null);
  const pointerAction = useRef(null);
  const itemColumnResize = useRef(null);
  const lineTotal = transaction.lines.reduce((sum, line) => sum + lineAmount(line), 0);
  const itemPageCount = Math.max(1, Math.ceil(transaction.lines.length / itemPageSize));
  const recordPageCount = Math.max(1, Math.ceil(transactions.length / recordPageSize));
  const visibleLines = transaction.lines
    .map((line, index) => ({ line, index }))
    .slice(itemPage * itemPageSize, (itemPage + 1) * itemPageSize);
  const visibleTransactions = transactions.slice(
    recordPage * recordPageSize,
    (recordPage + 1) * recordPageSize,
  );
  const gstTotal = numericValue(transaction.cgst) + numericValue(transaction.sgst);
  const netAmount =
    lineTotal -
    numericValue(transaction.discountAmount) -
    numericValue(transaction.schemeAmount) +
    gstTotal;
  const itemColumnMinimums = [90, 120, 70, 55, 55, 70, 75, 80, 48];

  const resizeItemColumn = (columnIndex, event) => {
    if (itemColumnResize.current?.pointerId !== event.pointerId) return;
    const { startX, startWidth } = itemColumnResize.current;
    const nextWidth = Math.max(
      itemColumnMinimums[columnIndex],
      startWidth + event.clientX - startX,
    );
    setItemColumnWidths((widths) => widths.map((width, index) => (
      index === columnIndex ? nextWidth : width
    )));
  };

  const renderItemColumnResizer = (columnIndex, label) => (
    <button
      className="transaction-column-resizer"
      type="button"
      aria-label={`Resize ${label} column`}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        itemColumnResize.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: itemColumnWidths[columnIndex],
        };
      }}
      onPointerMove={(event) => resizeItemColumn(columnIndex, event)}
      onPointerUp={(event) => {
        if (itemColumnResize.current?.pointerId === event.pointerId) {
          itemColumnResize.current = null;
        }
      }}
      onPointerCancel={() => {
        itemColumnResize.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const adjustment = event.key === "ArrowRight" ? 10 : -10;
        setItemColumnWidths((widths) => widths.map((width, index) => (
          index === columnIndex
            ? Math.max(itemColumnMinimums[columnIndex], width + adjustment)
            : width
        )));
      }}
    />
  );

  const findTransactions = useCallback(async (query = "") => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_URL}?type=${type}&search=${encodeURIComponent(query)}`,
      );
      const data = await readApiResponse(response);
      setTransactions(data.transactions);
      setRecordPage(0);
      if (data.transactions.length === 0) setNotice(`No matching ${config.title.toLowerCase()} records.`);
    } catch (requestError) {
      setError(requestError.message || "Unable to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [type, config.title]);

  const startNew = useCallback(async (lines) => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/next-numbers?type=${type}`);
      const data = await readApiResponse(response);
      setTransaction({ ...emptyTransaction(data), ...(lines ? { lines } : {}) });
      setItemPage(0);
      setMode("add");
      return true;
    } catch (requestError) {
      setError(requestError.message || "Unable to generate transaction numbers.");
      return false;
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    setItemPage((page) => Math.min(page, Math.max(0, itemPageCount - 1)));
  }, [itemPageCount]);

  useEffect(() => {
    setRecordPage((page) => Math.min(page, Math.max(0, recordPageCount - 1)));
  }, [recordPageCount]);

  useEffect(() => {
    if (!isAccountPickerOpen) return undefined;

    let active = true;
    const timeoutId = window.setTimeout(async () => {
      setAccountPickerLoading(true);
      setAccountPickerError("");
      try {
        const response = await fetch(
          `${API_URL}/accounts?type=${type}&search=${encodeURIComponent(accountSearch)}`,
        );
        const data = await readApiResponse(response);
        if (active) setAccountPickerAccounts(data.accounts);
      } catch (requestError) {
        if (active) setAccountPickerError(requestError.message || "Unable to search suppliers.");
      } finally {
        if (active) setAccountPickerLoading(false);
      }
    }, accountSearch ? 200 : 0);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [isAccountPickerOpen, accountSearch, type]);

  useEffect(() => {
    if (!isAccountPickerOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsAccountPickerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isAccountPickerOpen]);

  useEffect(() => {
    let active = true;
    const loadScreen = async () => {
      setLoading(true);
      setError("");
      try {
        const [accountsResponse, itemsResponse, nextResponse] = await Promise.all([
          fetch(`${API_URL}/accounts?type=${type}`),
          fetch(apiUrl("/api/items?search=")),
          fetch(`${API_URL}/next-numbers?type=${type}`),
        ]);
        const [accountData, itemData, numberData] = await Promise.all([
          readApiResponse(accountsResponse),
          readApiResponse(itemsResponse),
          readApiResponse(nextResponse),
        ]);
        if (!active) return;
        setAccounts(accountData.accounts);
        setItems(itemData.items);
        setTransaction(emptyTransaction(numberData));
      } catch (requestError) {
        if (active) setError(requestError.message || "Unable to load transaction details.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadScreen();
    findTransactions();
    return () => {
      active = false;
    };
  }, [type, findTransactions]);

  const selectAccount = (accountCode, selectedAccount) => {
    const selected = selectedAccount || accounts.find((account) => account.code === accountCode);
    setTransaction((current) => ({
      ...current,
      accountCode,
      name: selected?.name || "",
      doorNo: selected?.doorno || "",
      street: selected?.street || "",
      area: selected?.area || "",
      city: selected?.city || "",
      phone: selected?.phone || "",
      cell: selected?.cell || "",
      mailId: selected?.mailid || "",
    }));
  };

  const openAccountPicker = (initialSearch = "") => {
    setAccountSearch(initialSearch);
    setAccountPickerAccounts(accounts);
    setAccountPickerError("");
    setIsAccountPickerOpen(true);
  };

  const chooseAccount = (account) => {
    setAccounts((current) => [
      ...current.filter((currentAccount) => currentAccount.code !== account.code),
      account,
    ]);
    selectAccount(account.code, account);
    setIsAccountPickerOpen(false);
    setError("");
    setNotice("");
  };

  const resolveAccount = async (accountCodeValue = transaction.accountCode) => {
    const accountCode = accountCodeValue.trim();
    if (!accountCode) return;
    const existingAccount = accounts.find((account) => account.code === accountCode);
    if (existingAccount) {
      selectAccount(accountCode, existingAccount);
      setError("");
      return;
    }
    try {
      const response = await fetch(
        `${API_URL}/accounts?type=${type}&search=${encodeURIComponent(accountCode)}`,
      );
      const data = await readApiResponse(response);
      const selected = data.accounts.find((account) => account.code === accountCode);
      if (!selected) {
        setError(`No eligible account found with code ${accountCode}.`);
        return;
      }
      setAccounts((current) => [
        ...current.filter((account) => account.code !== selected.code),
        selected,
      ]);
      selectAccount(selected.code, selected);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Unable to find the account.");
    }
  };

  const resolveItemCode = async (index, itemCode) => {
    if (!itemCode || items.some((item) => item.code === itemCode)) return;
    try {
      const response = await fetch(
        apiUrl(`/api/items?search=${encodeURIComponent(itemCode)}`),
      );
      const data = await readApiResponse(response);
      const selected = data.items.find((item) => item.code === itemCode);
      if (!selected) {
        setError(`No item found with code ${itemCode}.`);
        return;
      }
      setItems((current) => [
        ...current.filter((item) => item.code !== selected.code),
        selected,
      ]);
      setTransaction((current) => ({
        ...current,
        lines: current.lines.map((line, lineIndex) => (
          lineIndex === index && line.itemCode === itemCode
            ? {
              ...line,
              itemName: selected.name,
              price: selected.price === undefined ? line.price : numericValue(selected.price),
            }
            : line
        )),
      }));
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Unable to find the item.");
    }
  };

  const updateLine = (index, field, value) => {
    setTransaction((current) => {
      const lines = current.lines.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        const nextLine = { ...line, [field]: value };
        if (field === "itemCode") {
          const selected = items.find((item) => item.code === value);
          nextLine.itemName = selected?.name || "";
          if (selected) {
            nextLine.price = numericValue(selected.price);
          }
        }
        nextLine.amount = lineAmount(nextLine);
        return nextLine;
      });
      if (
        isPurchaseScreen
        && index === current.lines.length - 1
        && ["itemCode", "itemName"].includes(field)
        && String(value).trim()
      ) {
        lines.push(emptyLine());
      }
      const gross = lines.reduce((sum, line) => sum + lineAmount(line), 0);
      const discountAmount = numericValue(current.discountPercent) > 0
        ? gross * numericValue(current.discountPercent) / 100
        : current.discountAmount;
      return { ...current, lines, discountAmount };
    });
  };

  const updateTotals = (field, value) => {
    setTransaction((current) => {
      if (field === "discountPercent") {
        const gross = current.lines.reduce((sum, line) => sum + lineAmount(line), 0);
        return {
          ...current,
          discountPercent: value,
          discountAmount: gross * numericValue(value) / 100,
        };
      }
      if (field === "discountAmount") {
        return { ...current, discountPercent: 0, discountAmount: value };
      }
      return { ...current, [field]: value };
    });
  };

  const addLine = () => {
    setItemPage(Math.floor(transaction.lines.length / itemPageSize));
    setTransaction((current) => ({ ...current, lines: [...current.lines, emptyLine()] }));
  };

  const selectTransaction = async (id) => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/${type}/${id}`);
      const data = await readApiResponse(response);
      setTransaction(data.transaction);
      setItemPage(0);
      setMode("view");
    } catch (requestError) {
      setError(requestError.message || "Unable to load the transaction.");
    } finally {
      setLoading(false);
    }
  };

  const saveTransaction = async (event) => {
    event.preventDefault();
    const lines = transaction.lines.filter((line) => line.itemCode || line.itemName);
    if (!transaction.accountCode) {
      setError("Select an account before saving.");
      return;
    }
    if (lines.length === 0) {
      setError("Add at least one item before saving.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    const isAdding = mode === "add";
    try {
      const response = await fetch(
        isAdding
          ? `${API_URL}/${type}`
          : `${API_URL}/${type}/${transaction.id}`,
        {
          method: isAdding ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...transaction, lines }),
        },
      );
      const data = await readApiResponse(response);
      setTransaction(data.transaction);
      setMode("view");
      await findTransactions(search);
      setNotice(isAdding ? `${config.title} saved.` : `${config.title} updated.`);
    } catch (requestError) {
      setError(requestError.message || "Unable to save the transaction.");
    } finally {
      setLoading(false);
    }
  };

  const removeTransaction = async () => {
    if (!transaction.id) return;
    if (!window.confirm(`Remove ${config.title} ${transaction.invoiceNo}?`)) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/${type}/${transaction.id}`, {
        method: "DELETE",
      });
      await readApiResponse(response);
      await findTransactions(search);
      await startNew();
      setNotice(`${config.title} removed.`);
    } catch (requestError) {
      setError(requestError.message || "Unable to remove the transaction.");
    } finally {
      setLoading(false);
    }
  };

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const lines = parseCsv(await file.text());
      setItemPage(0);
      if (mode === "add") {
        setTransaction((current) => {
          const gross = lines.reduce((sum, line) => sum + lineAmount(line), 0);
          return {
            ...current,
            lines,
            discountAmount: numericValue(current.discountPercent) > 0
              ? gross * numericValue(current.discountPercent) / 100
              : current.discountAmount,
          };
        });
        setNotice(`${lines.length} item rows imported.`);
      } else {
        if (await startNew(lines)) setNotice(`${lines.length} item rows imported.`);
      }
      setError("");
    } catch (importError) {
      setError(importError.message || "Unable to import the CSV file.");
    }
  };

  const handlePointerDown = (event) => {
    onFocus();
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const action = target.closest("[data-window-drag-handle]")
      ? "move"
      : target.closest("[data-window-resize-handle]")
        ? "resize"
        : null;
    if (
      !action
      || maximized
      || (action === "move" && target.closest("button, input, select, a"))
    ) return;

    pointerAction.current = {
      action,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: geometry.left,
      top: geometry.top,
      width: geometry.width,
      height: geometry.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const handlePointerMove = (event) => {
    const action = pointerAction.current;
    if (!action || action.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - action.startX;
    const deltaY = event.clientY - action.startY;

    if (action.action === "move") {
      onMove(
        Math.max(0, Math.min(action.left + deltaX, window.innerWidth - 180)),
        Math.max(72, Math.min(action.top + deltaY, window.innerHeight - 100)),
      );
      return;
    }

    const maxWidth = Math.max(280, window.innerWidth - action.left - 12);
    const maxHeight = Math.max(240, window.innerHeight - action.top - 12);
    onResize(
      Math.min(maxWidth, Math.max(Math.min(560, maxWidth), action.width + deltaX)),
      Math.min(maxHeight, Math.max(Math.min(360, maxHeight), action.height + deltaY)),
    );
  };

  const handlePointerUp = (event) => {
    if (pointerAction.current?.pointerId === event.pointerId) {
      pointerAction.current = null;
    }
  };

  if (minimized) {
    return null;
  }

  const isReadOnly = mode === "view";

  return (
    <section
      className={`transaction-window ${maximized ? "is-maximized" : ""} ${isActive ? "is-active" : "is-inactive"}`}
      style={{
        display: isWorkspaceActive ? undefined : "none",
        zIndex: geometry.zIndex,
        ...(maximized ? {} : {
          left: geometry.left,
          top: geometry.top,
          width: geometry.width,
          height: geometry.height,
        }),
      }}
      aria-labelledby={`transaction-title-${windowId}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="transaction-screen-header mb-[18px] flex items-start justify-between" data-window-drag-handle>
        <div>
          <p className="eyebrow">TRANSACTIONS</p>
          <h1 id={`transaction-title-${windowId}`} className="m-0 text-[clamp(24px,3vw,30px)] font-bold tracking-[-1px] text-[#1c2b24] dark:text-[#e3ebe6]">{config.title}</h1>
          <p className="mt-2 text-sm text-[#78857f] dark:text-[#b2c0b7]">Enter and manage {config.title.toLowerCase()} invoices.</p>
        </div>
        <div className="flex gap-[7px] print:hidden">
          {!isPurchaseScreen && (
            <button
              type="button"
              className={button}
              aria-expanded={isSearchOpen}
              aria-controls={`transaction-search-form-${screenKey}`}
              onClick={() => setIsSearchOpen((open) => !open)}
            >
              Find
            </button>
          )}
          {(type === "sale" || type === "purchase") && (
            <button type="button" className={`${button} ${primaryButton}`} onClick={() => onNewWindow(type)}>+ New {config.title}</button>
          )}
          <button type="button" className="grid h-[34px] w-[34px] place-items-center rounded-md border border-[#dfe7e2] bg-white text-[21px] text-[#536159] hover:bg-[#f3f8f5] dark:border-[#38483f] dark:bg-[#1a241f] dark:text-[#d3ded7]" aria-label="Minimize screen" title="Minimize" onClick={onMinimize}>−</button>
          <button type="button" className="grid h-[34px] w-[34px] place-items-center rounded-md border border-[#dfe7e2] bg-white text-[15px] text-[#536159] hover:bg-[#f3f8f5] dark:border-[#38483f] dark:bg-[#1a241f] dark:text-[#d3ded7]" aria-label={maximized ? "Restore screen size" : "Maximize screen"} title={maximized ? "Restore" : "Maximize"} onClick={onMaximize}>{maximized ? "❐" : "□"}</button>
          <button type="button" className="grid h-[34px] w-[34px] place-items-center rounded-md border border-[#dfe7e2] bg-white text-[21px] text-[#a8403a] hover:bg-[#f3f8f5] dark:border-[#38483f] dark:bg-[#1a241f]" aria-label="Close screen" title="Close" onClick={onClose}>×</button>
        </div>
      </div>

      <div className={`${card} transaction-card${isPurchaseScreen ? " transaction-purchase-card" : ""}`}>
        {isSearchOpen && (
          <form
            id={`transaction-search-form-${screenKey}`}
            className="transaction-search-form grid grid-cols-[auto_minmax(120px,1fr)_auto] items-center gap-2 border-b border-[#edf1ef] pb-2 dark:border-[#2a3931] print:hidden max-[700px]:grid-cols-[minmax(0,1fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              findTransactions(search);
            }}
          >
            <label className={`${fieldLabel} max-[700px]:col-span-2`} htmlFor={`transaction-search-${screenKey}`}>Find by invoice, feed no. or account</label>
            <input
              className={input}
              id={`transaction-search-${screenKey}`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Invoice, feed no. or account"
            />
            <button className={`${button} ${primaryButton}`} type="submit" disabled={loading}>Search</button>
          </form>
        )}

        <form
          id={`transaction-entry-form-${screenKey}`}
          className="transaction-entry-form"
          onSubmit={saveTransaction}
        >
          <div className={`transaction-account-grid grid grid-cols-2 gap-3 py-[17px] pb-5 max-[520px]:grid-cols-1${isSaleScreen ? " transaction-sale-account-grid" : ""}`}>
            <div className="transaction-account-left grid min-w-0 gap-1.5">
              <label className="transaction-inline-field grid min-w-0 gap-1.5">
                <span className={fieldLabel}>Code <b className="text-[#ba4b41]">*</b></span>
                <div className="flex min-w-0 items-center gap-1">
                  <input
                    className={`${input} min-w-0 flex-1`}
                    list={isSupplierScreen ? undefined : `transaction-accounts-${screenKey}`}
                    value={transaction.accountCode}
                    required
                    readOnly={isReadOnly}
                    maxLength={50}
                    onChange={(event) => selectAccount(event.target.value)}
                    onBlur={isSupplierScreen ? undefined : resolveAccount}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      if (isSupplierScreen && !isReadOnly) {
                        openAccountPicker(event.currentTarget.value.trim());
                      } else if (!isReadOnly) {
                        resolveAccount(event.currentTarget.value);
                      }
                    }}
                    placeholder="Select account code"
                  />
                  {isSupplierScreen && !isReadOnly && (
                    <button
                      type="button"
                      className={`${button} !h-9 !min-h-9 shrink-0 !px-2`}
                      aria-label="Enter to choose supplier"
                      title="Enter to choose supplier"
                      onClick={() => openAccountPicker(transaction.accountCode.trim())}
                    >
                      Enter
                    </button>
                  )}
                </div>
                {!isSupplierScreen && (
                  <datalist id={`transaction-accounts-${screenKey}`}>
                    {accounts.map((account) => (
                      <option key={account.code} value={account.code}>{account.name}</option>
                    ))}
                  </datalist>
                )}
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-name" : ""}`}>
                <span className={fieldLabel}>Name</span>
                <input className={input} value={transaction.name} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-cell" : ""}`}>
                <span className={fieldLabel}>Cell</span>
                <input className={input} value={transaction.cell} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-city" : ""}`}>
                <span className={fieldLabel}>City</span>
                <input className={input} value={transaction.city} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-area" : ""}`}>
                <span className={fieldLabel}>Area</span>
                <input className={input} value={transaction.area} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-street" : ""}`}>
                <span className={fieldLabel}>Street</span>
                <input className={input} value={transaction.street} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-door-no" : ""}`}>
                <span className={fieldLabel}>D.No</span>
                <input className={input} value={transaction.doorNo} readOnly />
              </label>
            </div>
              <div className="transaction-account-right grid min-w-0 content-start gap-1.5">
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-bill-type" : ""}`}>
                <span className={fieldLabel}>Bill Type</span>
                <select
                  className={input}
                  value={transaction.billType}
                  disabled={isReadOnly}
                  onChange={(event) => setTransaction((current) => ({ ...current, billType: event.target.value }))}
                >
                  <option value="cash">Cash</option>
                  <option value="credit">Credit</option>
                  <option value="upi">UPI</option>
                </select>
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-feed-no" : ""}`}>
                <span className={fieldLabel}>Feed No</span>
                <input className={input} value={transaction.feedNo} readOnly />
              </label>
              <label className={`transaction-inline-field grid min-w-0 gap-1.5${isSaleScreen ? " transaction-sale-compact-date" : ""}`}>
                <span className={fieldLabel}>Date</span>
                <input
                  className={input}
                  value={transaction.createdAt
                    ? new Date(transaction.createdAt).toLocaleDateString()
                    : new Date().toLocaleDateString()}
                  readOnly
                />
              </label>
              {isSaleScreen && (
                <div className={`transaction-account-totals grid min-w-0 grid-cols-2 gap-1.5${isPurchaseScreen ? " transaction-purchase-compact-totals" : ""}`}>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Dis%</span>
                    <input className={input} type="number" min="0" step="0.01" value={transaction.discountPercent} readOnly={isReadOnly} onChange={(event) => updateTotals("discountPercent", event.target.value)} />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Dis Amt</span>
                    <input className={input} type="number" min="0" step="0.01" value={transaction.discountAmount} readOnly={isReadOnly} onChange={(event) => updateTotals("discountAmount", event.target.value)} />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Schamt</span>
                    <input className={input} type="number" min="0" step="0.01" value={transaction.schemeAmount} readOnly={isReadOnly} onChange={(event) => updateTotals("schemeAmount", event.target.value)} />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>CGST</span>
                    <input className={input} type="number" min="0" step="0.01" value={transaction.cgst} readOnly={isReadOnly} onChange={(event) => updateTotals("cgst", event.target.value)} />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>SGST</span>
                    <input className={input} type="number" min="0" step="0.01" value={transaction.sgst} readOnly={isReadOnly} onChange={(event) => updateTotals("sgst", event.target.value)} />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Total GST</span>
                    <input className={input} value={gstTotal.toFixed(2)} readOnly />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Net Amt</span>
                    <input className={`${input} font-bold text-[#1d704f]`} value={netAmount.toFixed(2)} readOnly />
                  </label>
                  <label className="transaction-inline-field grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Gross</span>
                    <input className={input} value={lineTotal.toFixed(2)} readOnly />
                  </label>
                </div>
              )}
              </div>
          </div>

          <div className="transaction-items-heading my-2 flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold text-[#293a31] dark:text-[#e3ebe6]">Items</h2>
            <div className="flex items-center gap-2 text-xs text-[#85918b]">
              <span>{transaction.lines.filter((line) => line.itemCode || line.itemName).length} rows · {itemPage + 1}/{itemPageCount}</span>
              <button type="button" className={button} disabled={itemPage === 0} onClick={() => setItemPage((page) => Math.max(0, page - 1))} aria-label="Previous item rows">‹</button>
              <button type="button" className={button} disabled={itemPage + 1 >= itemPageCount} onClick={() => setItemPage((page) => Math.min(itemPageCount - 1, page + 1))} aria-label="Next item rows">›</button>
            </div>
          </div>
          <div className={`transaction-item-table hidden min-[800px]:block${isSaleScreen ? " transaction-sale-item-table" : ""}`}>
            <table
              className="w-full border-collapse text-left text-xs"
              style={isSaleScreen ? {
                width: `max(100%, ${itemColumnWidths.slice(0, 8).reduce((sum, width) => sum + width, 0)}px)`,
                tableLayout: "fixed",
              } : undefined}
            >
              {isSaleScreen && (
                <colgroup>
                  {itemColumnWidths.slice(0, 8).map((width, index) => (
                    <col key={index} style={{ width }} />
                  ))}
                </colgroup>
              )}
              <thead>
                <tr>
                  <th className={`${tableHeader} min-w-[115px]`}>Item Code{isSaleScreen && renderItemColumnResizer(0, "Item Code")}</th>
                  <th className={`${tableHeader} min-w-[150px]`}>Item Name{isSaleScreen && renderItemColumnResizer(1, "Item Name")}</th>
                  <th className={tableHeader}>Price{isSaleScreen && renderItemColumnResizer(2, "Price")}</th>
                  <th className={tableHeader}>Qty{isSaleScreen && renderItemColumnResizer(3, "Quantity")}</th>
                  <th className={tableHeader}>Free{isSaleScreen && renderItemColumnResizer(4, "Free")}</th>
                  <th className={tableHeader}>Exp Yr{isSaleScreen && renderItemColumnResizer(5, "Expiry year")}</th>
                  <th className={tableHeader}>Exp Month{isSaleScreen && renderItemColumnResizer(6, "Expiry month")}</th>
                  <th className={tableHeader}>Amount{isSaleScreen && renderItemColumnResizer(7, "Amount")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleLines.map(({ line, index }) => (
                  <tr className={`text-[#46564e] hover:bg-[#f0f7f3] dark:text-[#b2c0b7] dark:hover:bg-[#26372e]${isSaleScreen ? " transaction-sale-item-row" : ""}`} key={`${line.id || "new"}-${index}`}>
                    <td className={`${tableCell} min-w-[115px]`}>
                      <input
                        className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                        list={`transaction-items-${screenKey}`}
                        value={line.itemCode}
                        readOnly={isReadOnly}
                        maxLength={50}
                        onChange={(event) => updateLine(index, "itemCode", event.target.value)}
                        onBlur={(event) => resolveItemCode(index, event.target.value.trim())}
                        aria-label={`Item code row ${index + 1}`}
                      />
                    </td>
                    <td className={`${tableCell} min-w-[150px]`}>
                      <input
                        className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                        value={line.itemName}
                        readOnly={isReadOnly || Boolean(line.itemCode)}
                        maxLength={200}
                        onChange={(event) => updateLine(index, "itemName", event.target.value)}
                        aria-label={`Item name row ${index + 1}`}
                      />
                    </td>
                    {["price", "qty", "free", "expYear", "expMonth"].map((field) => (
                      <td className={tableCell} key={field}>
                        <input
                          className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                          type="number"
                          min="0"
                          step={field === "expYear" || field === "expMonth" ? "1" : "0.01"}
                          value={line[field]}
                          readOnly={isReadOnly}
                          onChange={(event) => updateLine(index, field, event.target.value)}
                          aria-label={`${field} row ${index + 1}`}
                        />
                      </td>
                    ))}
                    <td className={`${tableCell} text-right tabular-nums`}>{lineAmount(line).toFixed(2)}</td>
                  </tr>
                ))}
                {!isReadOnly && !isPurchaseScreen && (
                  <tr className="print:hidden">
                    <td className={tableCell} colSpan="8">
                      <button
                        type="button"
                        className="py-1 text-xs font-semibold text-[#23734f]"
                        onClick={addLine}
                      >
                        + Add item row
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className={`transaction-lines-grid grid gap-3 min-[800px]:hidden${isSaleScreen ? " transaction-sale-lines-grid" : ""}`}>
            {visibleLines.map(({ line, index }) => (
              <div className={`grid min-w-0 gap-3 rounded-lg border border-[#e9efec] bg-[#fbfcfb] p-3 dark:border-[#2a3931] dark:bg-[#1a241f]${isSaleScreen ? " transaction-sale-line-card" : ""}`} key={`${line.id || "mobile"}-${index}`}>
                <div className={`grid min-w-0 grid-cols-2 gap-3${isSaleScreen ? " transaction-sale-line-fields" : ""}`}>
                  <label className="grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Item Code</span>
                    <input
                      className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                      list={`transaction-items-${screenKey}`}
                      value={line.itemCode}
                      readOnly={isReadOnly}
                      maxLength={50}
                      onChange={(event) => updateLine(index, "itemCode", event.target.value)}
                      onBlur={(event) => resolveItemCode(index, event.target.value.trim())}
                      aria-label={`Item code row ${index + 1}`}
                    />
                  </label>
                  <label className="grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Item Name</span>
                    <input
                      className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                      value={line.itemName}
                      readOnly={isReadOnly || Boolean(line.itemCode)}
                      maxLength={200}
                      onChange={(event) => updateLine(index, "itemName", event.target.value)}
                      aria-label={`Item name row ${index + 1}`}
                    />
                  </label>
                  {[
                    ["price", "Price"],
                    ["qty", "Qty"],
                    ["free", "Free"],
                    ["expYear", "Exp Yr"],
                    ["expMonth", "Exp Month"],
                  ].map(([field, label]) => (
                    <label className="grid min-w-0 gap-1.5" key={field}>
                      <span className={fieldLabel}>{label}</span>
                      <input
                        className={isSaleScreen ? `${input} transaction-sale-grid-input` : input}
                        type="number"
                        min="0"
                        step={field === "expYear" || field === "expMonth" ? "1" : "0.01"}
                        value={line[field]}
                        readOnly={isReadOnly}
                        onChange={(event) => updateLine(index, field, event.target.value)}
                        aria-label={`${field} row ${index + 1}`}
                      />
                    </label>
                  ))}
                  <div className="grid min-w-0 gap-1.5">
                    <span className={fieldLabel}>Amount</span>
                    <span className="flex h-9 items-center rounded-md bg-[#f0f7f3] px-2 text-sm font-semibold tabular-nums text-[#1d704f] dark:bg-[#26372e] dark:text-[#8bd1ac]">
                      {lineAmount(line).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {!isReadOnly && !isPurchaseScreen && (
              <button
                type="button"
                className="min-h-9 rounded-md border border-dashed border-[#a9cdb9] text-xs font-semibold text-[#23734f]"
                onClick={addLine}
              >
                + Add item row
              </button>
            )}
          </div>
          <datalist id={`transaction-items-${screenKey}`}>
            {items.map((item) => (
              <option key={item.code} value={item.code}>{item.name}</option>
            ))}
          </datalist>

          <div className="transaction-totals-grid my-[17px] mb-5 grid grid-cols-2 gap-3 max-[520px]:grid-cols-1">
            {!isSaleScreen && (
              <>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Dis%</span>
                  <input className={input} type="number" min="0" step="0.01" value={transaction.discountPercent} readOnly={isReadOnly} onChange={(event) => updateTotals("discountPercent", event.target.value)} />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Dis Amt</span>
                  <input className={input} type="number" min="0" step="0.01" value={transaction.discountAmount} readOnly={isReadOnly} onChange={(event) => updateTotals("discountAmount", event.target.value)} />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Schamt</span>
                  <input className={input} type="number" min="0" step="0.01" value={transaction.schemeAmount} readOnly={isReadOnly} onChange={(event) => updateTotals("schemeAmount", event.target.value)} />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>CGST</span>
                  <input className={input} type="number" min="0" step="0.01" value={transaction.cgst} readOnly={isReadOnly} onChange={(event) => updateTotals("cgst", event.target.value)} />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>SGST</span>
                  <input className={input} type="number" min="0" step="0.01" value={transaction.sgst} readOnly={isReadOnly} onChange={(event) => updateTotals("sgst", event.target.value)} />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Total GST</span>
                  <input className={input} value={gstTotal.toFixed(2)} readOnly />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Net Amt</span>
                  <input className={`${input} font-bold text-[#1d704f]`} value={netAmount.toFixed(2)} readOnly />
                </label>
                <label className="transaction-inline-field grid min-w-0 gap-1.5">
                  <span className={fieldLabel}>Gross</span>
                  <input className={input} value={lineTotal.toFixed(2)} readOnly />
                </label>
              </>
            )}
          </div>

          {!isPurchaseScreen && (
            <div className="transaction-actions flex flex-wrap gap-[9px] border-b border-[#edf1ef] pb-[18px] dark:border-[#2a3931] print:hidden" aria-label={`${config.title} actions`}>
              <button type="button" className={button} onClick={() => startNew()} disabled={loading}>Cancel</button>
              {config.hasImport && (
                <>
                  <input ref={fileInputRef} className="hidden" type="file" accept=".csv,text/csv" onChange={importCsv} />
                  <button type="button" className={button} onClick={() => fileInputRef.current?.click()} disabled={loading}>Import</button>
                  <span className="self-center text-[11px] text-[#78857f] dark:text-[#b2c0b7]">CSV columns: itemCode, itemName, price, qty, free, expYear, expMonth, amount</span>
                </>
              )}
              <button type="button" className={button} onClick={() => setMode("edit")} disabled={!transaction.id || mode !== "view" || loading}>Edit</button>
              <button type="button" className={button} onClick={() => window.print()} disabled={loading}>Print</button>
              <button type="submit" className={`${button} ${primaryButton}`} disabled={mode === "view" || loading}>{loading ? "Saving..." : "Save"}</button>
              <button type="button" className={`${button} ml-auto max-[520px]:ml-0 text-[#a8403a]`} onClick={removeTransaction} disabled={!transaction.id || mode !== "view" || loading}>Remove</button>
            </div>
          )}
        </form>

        {isPurchaseScreen && (
          <aside className="transaction-purchase-toolbar print:hidden" aria-label="Purchase actions">
            <input ref={fileInputRef} className="hidden" type="file" accept=".csv,text/csv" onChange={importCsv} />
            <button
              type="button"
              className={button}
              aria-expanded={isSearchOpen}
              aria-controls={`transaction-search-form-${screenKey}`}
              onClick={() => setIsSearchOpen((open) => !open)}
            >
              Find
            </button>
            <button type="button" className={`${button} text-[#a8403a]`} onClick={removeTransaction} disabled={!transaction.id || mode !== "view" || loading}>Remove</button>
            <button type="button" className={button} onClick={() => fileInputRef.current?.click()} disabled={loading}>Import</button>
            <button type="button" className={button} onClick={() => setMode("edit")} disabled={!transaction.id || mode !== "view" || loading}>Edit</button>
            <button type="button" className={button} onClick={() => startNew()} disabled={loading}>Cancel</button>
            <button type="button" className={button} onClick={() => window.print()} disabled={loading}>Print</button>
            <button type="submit" form={`transaction-entry-form-${screenKey}`} className={`${button} ${primaryButton}`} disabled={mode === "view" || loading}>{loading ? "Saving..." : "Save"}</button>
            <p className="transaction-purchase-import-help">CSV columns: itemCode, itemName, price, qty, free, expYear, expMonth, amount</p>
          </aside>
        )}

        {error && <p className="mt-[14px] text-[13px] text-[#b13d36] print:hidden" role="alert">{error}</p>}
        {notice && <p className="mt-[14px] text-[13px] text-[#23734f] print:hidden" role="status">{notice}</p>}

        <div className="transaction-records pt-[18px] print:hidden">
          <div className="transaction-records-heading my-2 flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold text-[#293a31] dark:text-[#e3ebe6]">{config.title} records</h2>
            <div className="flex items-center gap-2 text-xs text-[#85918b]">
              <span>{loading ? "Loading..." : `${transactions.length === 0 ? 0 : recordPage * recordPageSize + 1}-${Math.min((recordPage + 1) * recordPageSize, transactions.length)} of ${transactions.length}`}</span>
              <button type="button" className={button} disabled={recordPage === 0} onClick={() => setRecordPage((page) => Math.max(0, page - 1))} aria-label="Previous transaction records">‹</button>
              <button type="button" className={button} disabled={recordPage + 1 >= recordPageCount} onClick={() => setRecordPage((page) => Math.min(recordPageCount - 1, page + 1))} aria-label="Next transaction records">›</button>
            </div>
          </div>
          <div className="transaction-record-table hidden min-[900px]:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr>
                  <th className={tableHeader}>Invoice No.</th>
                  <th className={tableHeader}>Feed No.</th>
                  <th className={tableHeader}>Account</th>
                  <th className={tableHeader}>Bill Type</th>
                  <th className={tableHeader}>Net Amt</th>
                  <th className={tableHeader}>Date</th>
                </tr>
              </thead>
              <tbody>
                {visibleTransactions.map((row) => (
                  <tr key={row.id} className={`cursor-pointer text-[#46564e] hover:bg-[#f0f7f3] dark:text-[#b2c0b7] dark:hover:bg-[#26372e] ${transaction.id === row.id ? "bg-[#f0f7f3] font-semibold text-[#1d704f] dark:bg-[#26372e]" : ""}`} onClick={() => selectTransaction(row.id)}>
                    <td className={tableCell}>{row.invoiceNo}</td>
                    <td className={tableCell}>{row.feedNo}</td>
                    <td className={tableCell}>{row.name}</td>
                    <td className={tableCell}>{row.billType}</td>
                    <td className={tableCell}>{numericValue(row.netAmount).toFixed(2)}</td>
                    <td className={tableCell}>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : ""}</td>
                  </tr>
                ))}
                {!loading && transactions.length === 0 && (
                  <tr><td className="border-b border-[#edf1ef] p-6 text-center text-[#87928c] dark:border-[#2a3931]" colSpan="6">No transactions to display.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="transaction-record-list grid gap-3 min-[900px]:hidden">
            {visibleTransactions.map((row) => (
              <button
                type="button"
                key={row.id}
                className={`grid min-w-0 gap-2 rounded-lg border p-3 text-left ${
                  transaction.id === row.id
                    ? "border-[#23815c] bg-[#f0f7f3] dark:bg-[#26372e]"
                    : "border-[#e9efec] bg-white hover:bg-[#f7f9f8] dark:border-[#2a3931] dark:bg-[#1a241f] dark:hover:bg-[#26372e]"
                }`}
                onClick={() => selectTransaction(row.id)}
              >
                <span className="break-words font-semibold text-[#1d704f] dark:text-[#8bd1ac]">{row.invoiceNo} · {row.name}</span>
                <span className="flex flex-wrap gap-x-3 gap-y-1 break-words text-xs text-[#536159] dark:text-[#b2c0b7]">
                  <span>Feed: {row.feedNo}</span>
                  <span>{row.billType}</span>
                  <span>Net: {numericValue(row.netAmount).toFixed(2)}</span>
                  <span>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : ""}</span>
                </span>
              </button>
            ))}
            {!loading && transactions.length === 0 && (
              <p className="m-0 p-6 text-center text-sm text-[#87928c]">No transactions to display.</p>
            )}
          </div>
        </div>
      </div>
      {!maximized && (
        <button
          type="button"
          className="transaction-resize-handle"
          data-window-resize-handle
          aria-label={`Resize ${config.title} screen`}
          title="Drag to resize"
        />
      )}
      {isAccountPickerOpen && isSupplierScreen && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4 print:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsAccountPickerOpen(false);
          }}
        >
          <section
            className="w-full max-w-[900px] rounded-xl border border-[#e9efec] bg-white p-5 shadow-2xl dark:border-[#2a3931] dark:bg-[#1a241f] max-[520px]:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`supplier-picker-title-${screenKey}`}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2
                  id={`supplier-picker-title-${screenKey}`}
                  className="m-0 text-lg font-semibold text-[#293a31] dark:text-[#e3ebe6]"
                >
                  Select supplier
                </h2>
                <p className="mt-1 text-xs text-[#78857f] dark:text-[#b2c0b7]">
                  Choose a supplier to add to this {config.title.toLowerCase()}.
                </p>
              </div>
              <button
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[#dfe7e2] bg-white text-lg text-[#536159] hover:bg-[#f3f8f5] dark:border-[#38483f] dark:bg-[#1a241f] dark:text-[#d3ded7]"
                type="button"
                aria-label="Close supplier search"
                onClick={() => setIsAccountPickerOpen(false)}
              >
                ×
              </button>
            </div>
            <label className="mb-3 grid gap-1.5 text-xs font-semibold text-[#536159] dark:text-[#b2c0b7]">
              Search supplier by code or name
              <input
                className={input}
                autoFocus
                type="search"
                value={accountSearch}
                onChange={(event) => setAccountSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                placeholder="Type a supplier code or name"
              />
            </label>
            <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#dfe7e2] dark:border-[#38483f]">
              {accountPickerLoading ? (
                <p className="m-0 p-6 text-center text-sm text-[#78857f] dark:text-[#b2c0b7]" role="status">
                  Searching suppliers...
                </p>
              ) : accountPickerError ? (
                <p className="m-0 p-6 text-center text-sm text-[#b13d36]" role="alert">
                  {accountPickerError}
                </p>
              ) : accountPickerAccounts.length === 0 ? (
                <p className="m-0 p-6 text-center text-sm text-[#87928c] dark:text-[#b2c0b7]">
                  No matching suppliers found.
                </p>
              ) : (
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      <th className={tableHeader} scope="col">Code</th>
                      <th className={tableHeader} scope="col">Supplier</th>
                      <th className={tableHeader} scope="col">Location</th>
                      <th className={tableHeader} scope="col">Phone / Cell</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountPickerAccounts.map((account) => (
                      <tr
                        key={account.code}
                        className="cursor-pointer text-[#46564e] hover:bg-[#f0f7f3] focus:bg-[#f0f7f3] focus:outline-none dark:text-[#b2c0b7] dark:hover:bg-[#26372e] dark:focus:bg-[#26372e]"
                        tabIndex={0}
                        aria-label={`Select ${account.name}, code ${account.code}`}
                        onClick={() => chooseAccount(account)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            chooseAccount(account);
                          }
                        }}
                      >
                        <td className={tableCell}>
                          <span className="font-semibold text-[#1d704f] dark:text-[#8bd1ac]">{account.code}</span>
                        </td>
                        <td className={tableCell}>{account.name}</td>
                        <td className={`${tableCell} whitespace-normal`}>
                          {[account.doorno, account.street, account.area, account.city, account.state].filter(Boolean).join(", ") || "—"}
                        </td>
                        <td className={tableCell}>{[account.phone, account.cell].filter(Boolean).join(" / ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
