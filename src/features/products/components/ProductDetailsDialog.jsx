import React from "react";
import { Link } from "react-router-dom";
import { Dialog } from "primereact/dialog";
import { Accordion, AccordionTab } from "primereact/accordion";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Divider } from "primereact/divider";
import { getComboContentFields } from "../../../utils/comboPacks";
import { DEV } from "../../../services/constants";

const entityName = (value, lookup = {}) =>
    typeof value === "object" ? value?.name : lookup[value] || value || "N/A";

const tierValue = (tier, modernKey, legacyKey, fallback = 0) =>
    tier?.[modernKey] ?? tier?.[legacyKey] ?? fallback;

export const ProductDetailsDialog = ({ product, brandLookup, categoryLookup, onHide }) => {
    const subCategory = product?.subCategory || product?.sub_category;
    const priceTiers = product?.priceList || product?.pricing?.priceList || [];
    const gallery = product?.media?.gallery || product?.media?.images || product?.images || [];
    const availableStock = priceTiers.reduce(
        (sum, tier) => sum + (Number(tierValue(tier, "stockQuantity", "stock_quantity")) || 0),
        0,
    );
    const gst = Number(product?.gst);
    const gstDisplay = Number.isFinite(gst)
        ? `${gst <= 1 ? Math.round(gst * 100) : gst}%`
        : "Inherited / not set";
    const comboContents = getComboContentFields(product);

    const resolveImgUrl = (value) => {
        const key = typeof value === "object" ? value?.image || value?.url : value;
        if (!key) return "";
        if (String(key).startsWith("http")) return key;
        return `${DEV}/getImage?image=${encodeURIComponent(key)}`;
    };

    return (
        <Dialog
            header={`Product details: ${product.name}`}
            visible
            style={{ width: "min(900px, 96vw)" }}
            modal
            onHide={onHide}
            className="p-fluid"
        >
            <Accordion activeIndex={0}>
                <AccordionTab header="Basic information">
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "1rem" }}>
                        <div>
                            <p><strong>Product name:</strong> {product.name}</p>
                            <p><strong>SKU / Product ID:</strong> {product.product_id || "N/A"}</p>
                            <p><strong>Slug / route:</strong> {product.slug || "N/A"}</p>
                            <p><strong>Brand:</strong> {entityName(product?.brand, brandLookup)}</p>
                            <p><strong>Category:</strong> {entityName(product?.category, categoryLookup)}</p>
                            <p><strong>Sub-category:</strong> {entityName(subCategory)}</p>
                        </div>
                        <div>
                            <p><strong>GST rate:</strong> {gstDisplay}</p>
                            <p><strong>HSN code:</strong> {product.hsn_code || "N/A"}</p>
                            <p><strong>Delivery time:</strong> {product.delivery_time || product.deliveryTime || "N/A"}</p>
                            <p><strong>Featured:</strong> {product.top_product ? "Yes" : "No"}</p>
                            <p><strong>Deal product:</strong> {product.deal_product ? "Yes" : "No"}</p>
                        </div>
                    </div>
                    {product.description && (
                        <>
                            <Divider />
                            <strong>Product description</strong>
                            <div style={{ padding: "0.75rem", background: "#f8fafc", borderRadius: "6px", overflowY: "auto", maxHeight: "180px", border: "1px solid #e2e8f0" }} dangerouslySetInnerHTML={{ __html: product.description }} />
                        </>
                    )}
                </AccordionTab>

                {comboContents.length > 0 && (
                    <AccordionTab header={`Combo contents (${comboContents.length})`}>
                        <div style={{ display: "grid", gap: "0.5rem" }}>
                            {comboContents.map((field) => (
                                <div key={field.key} style={{ display: "flex", justifyContent: "space-between", gap: "1rem", padding: "0.75rem 0", borderBottom: "1px solid #e2e8f0" }}>
                                    <span style={{ fontWeight: 600 }}>{field.label}</span>
                                    <span style={{ color: "#475569", textAlign: "right" }}>
                                        {field.value || "--"}{field.visible === false ? " (hidden)" : ""}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </AccordionTab>
                )}

                <AccordionTab header="Category specifications">
                    {product.specification && Object.keys(product.specification).length > 0 ? (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.5rem 2rem" }}>
                            {Object.entries(product.specification).map(([key, value]) => (
                                <div key={key} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "4px" }}>
                                    <span style={{ textTransform: "capitalize", color: "#64748b" }}>{key.replace(/_/g, " ")}:</span>
                                    <span style={{ fontWeight: 600 }}>{String(value)}</span>
                                </div>
                            ))}
                        </div>
                    ) : <p style={{ textAlign: "center", color: "#64748b" }}>No specifications stored.</p>}
                </AccordionTab>

                <AccordionTab header="Pricing and tiers">
                    <p><strong>Base reference price:</strong> ₹{product.price ?? product.pricing?.basePrice ?? "N/A"}</p>
                    {priceTiers.length > 0 ? (
                        <DataTable value={priceTiers} className="p-datatable-sm" responsiveLayout="scroll">
                            <Column field="number" header="Quantity break" />
                            <Column header="MRP" body={(row) => {
                                const value = tierValue(row, "originalPrice", "original_price", null);
                                return value ? `₹${value}` : "--";
                            }} />
                            <Column header="Selling price" body={(row) => `₹${tierValue(row, "sellingPrice", "price")}`} />
                            <Column header="Discount" body={(row) => row.discount ? `${row.discount}%` : "--"} />
                            <Column header="Pack weight (kg)" body={(row) => tierValue(row, "packWeight", "pack_weight", "--")} />
                            <Column header="Stock" body={(row) => tierValue(row, "stockQuantity", "stock_quantity")} />
                        </DataTable>
                    ) : <p style={{ textAlign: "center", color: "#64748b" }}>No pricing is configured.</p>}
                </AccordionTab>

                <AccordionTab header="Inventory">
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem" }}>
                        <div style={{ textAlign: "center", padding: "1rem", background: "#f0fdf4", borderRadius: "8px", border: "1px solid #86efac" }}>
                            <small style={{ color: "#15803d", fontWeight: 700 }}>AVAILABLE</small>
                            <h3 style={{ margin: "5px 0 0", color: "#166534" }}>{availableStock}</h3>
                        </div>
                        <div style={{ textAlign: "center", padding: "1rem", background: "#fffbeb", borderRadius: "8px", border: "1px solid #fde68a" }}>
                            <small style={{ color: "#b45309", fontWeight: 700 }}>RESERVED</small>
                            <h3 style={{ margin: "5px 0 0", color: "#92400e" }}>{product.inventory?.reservedStock ?? 0}</h3>
                        </div>
                        <div style={{ textAlign: "center", padding: "1rem", background: "#fef2f2", borderRadius: "8px", border: "1px solid #fca5a5" }}>
                            <small style={{ color: "#dc2626", fontWeight: 700 }}>LOW-STOCK ALERT</small>
                            <h3 style={{ margin: "5px 0 0", color: "#991b1b" }}>{product.inventory?.minimumStock ?? 0}</h3>
                        </div>
                    </div>
                </AccordionTab>

                <AccordionTab header="Product images and media">
                    <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
                        {gallery.length > 0 ? gallery.map((image, index) => (
                            <img
                                key={`${resolveImgUrl(image)}-${index}`}
                                src={resolveImgUrl(image)}
                                alt={`${product.name} view ${index + 1}`}
                                style={{ width: "90px", height: "90px", objectFit: "contain", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "4px" }}
                            />
                        )) : <p style={{ color: "#64748b" }}>No images uploaded.</p>}
                    </div>
                </AccordionTab>

                <AccordionTab header="SEO">
                    <p><strong>Meta title:</strong> {product.seo?.metaTitle || product.meta_title || "N/A"}</p>
                    <p><strong>Meta description:</strong> {product.seo?.metaDescription || product.meta_description || "N/A"}</p>
                    <p><strong>Canonical URL:</strong> {product.seo?.canonicalUrl || product.seo?.canonical || "N/A"}</p>
                    <p><strong>Keywords:</strong> {product.seo?.keywords?.join?.(", ") || "None"}</p>
                </AccordionTab>

                <AccordionTab header="Product relations">
                    <p><strong>Related products:</strong> {product.relatedProducts?.length || 0}</p>
                    <p><strong>Frequently bought together:</strong> {product.buyItWith?.length || 0}</p>
                </AccordionTab>
            </Accordion>
        </Dialog>
    );
};
