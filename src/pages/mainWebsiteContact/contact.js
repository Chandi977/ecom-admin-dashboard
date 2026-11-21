import React, { useEffect, useState } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import apiClient from "../../services/apiClient";
import { DEV } from "../../services/constants";
import moment from "moment/moment";

function ContactData({ embedded = false }) {
    const [manufacturers, setManufacturers] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        async function fetchData() {
            try {
                const response = await apiClient.get(`${DEV}/contact/form/get`);
                const rows = response?.data?.data;
                if (!cancelled) setManufacturers(Array.isArray(rows) ? rows : []);
            } catch (error) {
                console.error("Error fetching data from API:", error);
                if (!cancelled) setManufacturers([]);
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
            <DataTable
                className="datatable-responsive"
                value={manufacturers}
                loading={loading}
                paginator={true}
                paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport RowsPerPageDropdown"
                currentPageReportTemplate="Showing {first} to {last} of {totalRecords} Records"
                emptyMessage="No website contact enquiries yet."
                responsiveLayout="scroll"
                rows={6}
                dataKey="_id"
            >
                <Column field="name" header="Name" />
                <Column field="email" header="Email" />
                <Column field="phone_no" header="Phone No." />
                <Column field="message" header="Message" />
                <Column
                    field="createdAt"
                    header="Created At"
                    body={(rowData) => (
                        <div>
                            <p style={{ margin: 0 }}>{moment(rowData.createdAt).format("DD-MM-YY")}</p>
                            <p style={{ margin: 0, color: "#888", fontSize: 12 }}>{moment(rowData.createdAt).format("hh:mm a")}</p>
                        </div>
                    )}
                />
            </DataTable>
        </div>
    );

    if (embedded) return content;

    return (
        <div className="Page__Header" style={{ display: "flex", flexDirection: "column" }}>
            <div>
                <h2>Contact Data Main Website</h2>
            </div>
            <div className="grid">
                <div className="col-12">
                    {content}
                </div>
            </div>
        </div>
    );
}

export default ContactData;
