import { useState } from "react";
import { apiUrl } from "../api";
import useWindowDrag from "../hooks/useWindowDrag";

const API_URL = apiUrl("/api/accounts/report");

function getLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getInitialDateRange() {
  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    from: getLocalDateString(firstDayOfMonth),
    to: getLocalDateString(today),
  };
}

async function readReportResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(`Account report returned a non-JSON response (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Unable to load the account report (HTTP ${response.status}).`);
  }
  if (!Array.isArray(data.accounts)) {
    throw new Error("The account report returned invalid data.");
  }
  return data.accounts;
}

export default function AccountReport({
  type,
  minimized,
  maximized,
  isWorkspaceActive,
  geometry,
  onMinimize,
  onMaximize,
  onClose,
  onFocus,
  onMove,
}) {
  const isSupplier = type === "supplier";
  const title = isSupplier ? "Supplier Report" : "Customer Report";
  const dragHandlers = useWindowDrag({ geometry, maximized, onFocus, onMove });
  const [dateRange, setDateRange] = useState(getInitialDateRange);
  const [accounts, setAccounts] = useState([]);
  const [reportedRange, setReportedRange] = useState(null);
  const [hasRun, setHasRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runReport = async (event) => {
    event.preventDefault();
    if (dateRange.from > dateRange.to) {
      setError("The From date must be on or before the To date.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}?type=${type}`);
      const reportAccounts = await readReportResponse(response);
      setAccounts(reportAccounts);
      setReportedRange(dateRange);
      setHasRun(true);
    } catch (requestError) {
      setError(requestError.message || `Unable to load the ${title.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className={`transaction-window account-report-window ${maximized ? "is-maximized" : ""} ${isWorkspaceActive ? "is-active" : "is-inactive"}`}
      style={{
        display: minimized || !isWorkspaceActive ? "none" : undefined,
        zIndex: geometry.zIndex,
        ...(maximized ? {} : {
          left: geometry.left,
          top: geometry.top,
          width: geometry.width,
          height: geometry.height,
        }),
      }}
      aria-labelledby="account-report-title"
      {...dragHandlers}
    >
      <header className="account-report-window-header transaction-screen-header" data-window-drag-handle>
        <div>
          <p className="eyebrow">REPORTS</p>
          <h1 id="account-report-title">{title}</h1>
          <p>Select a date range, then run the report to display all {isSupplier ? "suppliers" : "customers"}.</p>
        </div>
        <div className="account-report-window-actions print:hidden">
          <button type="button" aria-label="Minimize report" title="Minimize" onClick={onMinimize}>−</button>
          <button
            type="button"
            aria-label={maximized ? "Restore report size" : "Maximize report"}
            title={maximized ? "Restore" : "Maximize"}
            onClick={onMaximize}
          >
            {maximized ? "❐" : "□"}
          </button>
          <button type="button" aria-label="Close report" title="Close" onClick={onClose}>×</button>
        </div>
      </header>

      <div className="account-report-screen">
        <form className="account-report-controls" onSubmit={runReport}>
          <label>
            <span>From date</span>
            <input
              type="date"
              value={dateRange.from}
              max={dateRange.to}
              required
              onChange={(event) => setDateRange((current) => ({ ...current, from: event.target.value }))}
            />
          </label>
          <label>
            <span>To date</span>
            <input
              type="date"
              value={dateRange.to}
              min={dateRange.from}
              required
              onChange={(event) => setDateRange((current) => ({ ...current, to: event.target.value }))}
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Running..." : "Run"}
          </button>
        </form>

        <p className="account-report-note">
          Account master records do not have a creation date, so the selected range is shown for reference and does not filter the results.
        </p>

        {error && <p className="account-report-message account-report-error" role="alert">{error}</p>}
        {loading ? (
          <p className="account-report-message" role="status">Loading {isSupplier ? "suppliers" : "customers"}...</p>
        ) : hasRun && !error ? (
          <section className="account-report-results" aria-label={`${title} results`}>
            <div className="account-report-results-heading">
              <h2>{isSupplier ? "Suppliers" : "Customers"}</h2>
              <span>{accounts.length} records · {reportedRange.from} to {reportedRange.to}</span>
            </div>
            {accounts.length > 0 ? (
              <div className="account-report-table-wrap">
                <table className="account-report-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Name</th>
                      <th scope="col">Door No.</th>
                      <th scope="col">Street</th>
                      <th scope="col">Area</th>
                      <th scope="col">City</th>
                      <th scope="col">State</th>
                      <th scope="col">GSTIN</th>
                      <th scope="col">Phone</th>
                      <th scope="col">Cell</th>
                      <th scope="col">Mail ID</th>
                      <th scope="col">Active</th>
                      <th scope="col">Show In</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account) => (
                      <tr key={account.code}>
                        <td>{account.code}</td>
                        <td>{account.name}</td>
                        <td>{account.doorno || "—"}</td>
                        <td>{account.street || "—"}</td>
                        <td>{account.area || "—"}</td>
                        <td>{account.city || "—"}</td>
                        <td>{account.state || "—"}</td>
                        <td>{account.gstin || "—"}</td>
                        <td>{account.phone || "—"}</td>
                        <td>{account.cell || "—"}</td>
                        <td>{account.mailid || "—"}</td>
                        <td>{account.active ? "Yes" : "No"}</td>
                        <td>{account.showin === "both" ? "Customer / Supplier" : account.showin}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="account-report-message">No {isSupplier ? "suppliers" : "customers"} found.</p>
            )}
          </section>
        ) : !hasRun ? (
          <p className="account-report-message">Choose the date range and select Run to display the report.</p>
        ) : null}
      </div>
    </section>
  );
}
