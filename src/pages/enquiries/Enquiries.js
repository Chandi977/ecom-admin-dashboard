import React from "react";
import LeadsCRM from "../leads/LeadsCRM";

// Website enquiries and custom-packaging requests are captured as leads with
// different sources, so the CRM is the single place to manage both workflows.
export default function Enquiries() {
    return <LeadsCRM />;
}
