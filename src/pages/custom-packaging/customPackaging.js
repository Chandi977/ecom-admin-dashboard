import React, { useEffect, useState } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import apiClient from "../../services/apiClient";
import { DEV } from "../../services/constants";

const DASH = "—";

// Structured fields are the primary source; fall back to the legacy
// name/email/phone/description fields for older submissions.
const textBody = (...keys) => (row) => {
    for (const key of keys) {
        const value = row?.[key];
        if (value !== undefined && value !== null && String(value).trim() !== "") {
            return String(value);
        }
    }
    return DASH;
};

const dateBody = (row) => {
    if (!row?.createdAt) return DASH;
    const date = new Date(row.createdAt);
    return Number.isNaN(date.getTime()) ? DASH : date.toLocaleString("en-IN");
};

function CustomPackaging({ embedded = false }) {
    const [manufacturers, setManufacturers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        async function fetchData() {
            setLoading(true);
            setError("");
            try {
                const response = await apiClient.get(DEV + "/custom/packaging/get");
                const rows = response?.data?.data;
                const list = Array.isArray(rows) ? rows : [];
                if (!cancelled) {
                    setManufacturers(
                        [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                    );
                }
            } catch (err) {
                if (!cancelled) {
                    console.error("Error fetching data from API:", err);
                    setManufacturers([]);
                    setError("Could not load custom packaging enquiries. Please refresh.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        fetchData();
        return () => {
            cancelled = true;
        };
    }, []);

    const content = (
        <div className={embedded ? "" : "card"}>
            {error && (
                <p style={{ color: "#d21f24", margin: "0 0 12px" }} role="alert">
                    {error}
                </p>
            )}
            <DataTable
                className="datatable-responsive"
                value={manufacturers}
                loading={loading}
                paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
                currentPageReportTemplate="Showing {first} to {last} of {totalRecords} Records"
                emptyMessage="No custom packaging enquiries yet."
                paginator={true}
                responsiveLayout="scroll"
                rows={6}
                dataKey="_id"
            >
                <Column header="Company Name" body={textBody("company_name", "name")} />
                <Column header="Product Category" body={textBody("product_category")} />
                <Column header="MOQ" body={textBody("moq")} />
                <Column header="Requirement" body={textBody("rich_text", "description")} />
                <Column header="Contact Person" body={textBody("contact_person_name", "name")} />
                <Column header="Mobile Number" body={textBody("contact_person_mobile_number", "phone")} />
                <Column header="Email" body={textBody("contact_person_email", "email")} />
                <Column header="Received" body={dateBody} />
            </DataTable>
        </div>
    );

    if (embedded) return content;

    return (
        <div className="Page__Header" style={{ display: "flex", flexDirection: "column" }}>
            <div>
                <h2>Custom Packaging Form</h2>
            </div>
            <div className="grid">
                <div className="col-12">
                    {content}
                </div>
            </div>
        </div>
    );
}

export default CustomPackaging;
