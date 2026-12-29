// Function to populate the dropdown
function initializeDropdown() {
    const selectElement = document.getElementById('eventSelect');
    
    // Safety check to ensure the dropdown exists
    if (!selectElement) return; 

    // Check if config loaded successfully
    if (typeof PORTAL_CONFIG !== 'undefined') {
        // Prevent duplicate options if called multiple times
        selectElement.innerHTML = '<option value="">Select Event / Program</option>';

        for (const [key, program] of Object.entries(PORTAL_CONFIG)) {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = program.title;
            selectElement.appendChild(option);
        }
    } else {
        console.error("PORTAL_CONFIG not found. Check if config.js is loading correctly.");
    }
}

// Detect if DOM is already loaded due to dynamic script injection
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeDropdown);
} else {
    initializeDropdown(); // Run immediately if DOM is already parsed
}

// Handle UI updates when the dropdown changes
function handleEventSelection() {
    const eventKey = document.getElementById("eventSelect").value;
    const certInput = document.getElementById("certNo");
    const resultDiv = document.getElementById("result");
    const eventTitle = document.getElementById("eventTitle");
    const eventSubTitle = document.getElementById("eventSubTitle");
    const eventLogo = document.getElementById("eventLogo");
    const header = document.getElementById("header");

    certInput.value = "";
    resultDiv.innerHTML = "";

    if (eventKey && PORTAL_CONFIG[eventKey]) {
        certInput.disabled = false;
        const details = PORTAL_CONFIG[eventKey];

        eventTitle.textContent = details.title;
        eventSubTitle.textContent = "Motilal Nehru National Institute of Technology Allahabad";
        
        eventTitle.style.color = "white";
        eventSubTitle.style.color = "white";

        header.style.borderBottom = `15px solid ${details.color || '#002147'}`;

        if (details.logo) {
            eventLogo.src = details.logo;
            eventLogo.style.display = "block";
        } else {
            eventLogo.style.display = "none";
        }
    } else {
        certInput.disabled = true;
        
        eventTitle.textContent = "ISEA Phase-III & MNNIT Allahabad";
        eventSubTitle.textContent = "Select an event below to verify";
        eventLogo.style.display = "none";
        header.style.borderBottom = "none";
    }
}

// Perform Verification Fetch
async function verifyCertificate() {
    const eventKey = document.getElementById("eventSelect").value;
    const certNo = document.getElementById("certNo").value.trim();
    const resultDiv = document.getElementById("result");

    if (!eventKey) return alert("Please select an event.");
    if (!certNo) return alert("Please enter a Certificate Number.");

    resultDiv.innerHTML = `
        <div class="verify-card">
            <div class="spinner"></div>
            <h3>Verifying Certificate</h3>
            <p style="color:#666;">Please wait while we check our secure records...</p>
        </div>
    `;

    const currentProgram = PORTAL_CONFIG[eventKey];

    try {
        const response = await fetch(`${currentProgram.apiUrl}?certNo=${encodeURIComponent(certNo)}`);
        const data = await response.json();
        renderResult(data);
    } catch (error) {
        resultDiv.innerHTML = `
            <div class="card">
                <div class="notfound">❌ Unable to connect to verification server. Please try again later.</div>
            </div>
        `;
        console.error("Fetch API Error:", error);
    }
}

// Render HTML for results


function renderResult(data) {

    if (data.found) {


        /* =============================================
           EXTRACT GOOGLE DRIVE FILE REFERENCE
           ============================================= */

        function getDriveReference(value, allowRawId = false) {

            const text = String(value ?? "").trim();

            if (!text) return null;

            // Raw Google Drive file ID
            if (
                allowRawId &&
                /^[A-Za-z0-9_-]+$/.test(text) &&
                !/^(na|none|null|undefined|download|view|pdf|pending|error|certificate|document)$/i.test(text)
            ) {

                return {
                    id: text,
                    key: ""
                };
            }

            // Accept only trusted Google file URLs
            if (!/^https:\/\/(?:drive\.google\.com|docs\.google\.com|drive\.usercontent\.google\.com)\//i.test(text)) {

                return null;
            }

            const id =
                text.match(
                    /\/d\/([A-Za-z0-9_-]+)(?:[/?#]|$)/i
                )?.[1] ||

                text.match(
                    /[?&]id=([A-Za-z0-9_-]+)(?:[&#]|$)/i
                )?.[1] || "";

            const key =
                text.match(
                    /[?&]resourcekey=([A-Za-z0-9_-]+)(?:[&#]|$)/i
                )?.[1] || "";

            return id ? { id, key } : null;
        }


        /* =============================================
           COMPATIBILITY WITH DIFFERENT JSON RESPONSES
           ============================================= */

        const references = [

            getDriveReference(data.documentId, true),

            getDriveReference(data.documentID, true),

            getDriveReference(data.fileId, true),

            getDriveReference(data.mergedDocId, true),

            getDriveReference(data.mergedDocID, true),

            getDriveReference(data.documentUrl),

            getDriveReference(data.mergedDocUrl),

            getDriveReference(data.mergedDocLink),

            getDriveReference(data.downloadUrl)

        ].filter(Boolean);


        // Actual resolved document ID
        const documentId = references[0]?.id || "";


        // Resource key for the same file
        const suppliedKey =
            String(data.documentResourceKey ?? "").trim();

        const resourceKey =
            /^[A-Za-z0-9_-]+$/.test(suppliedKey)

                ? suppliedKey

                : references.find(ref =>
                    ref.id === documentId && ref.key
                  )?.key || "";


        /* =============================================
           GENERATE CORRECT DOWNLOAD URL
           ============================================= */

        let downloadUrl = "";

        if (documentId) {

            const apiReference =
                getDriveReference(data.downloadUrl);

            // Prefer the download URL returned by Drive
            if (apiReference?.id === documentId) {

                downloadUrl =
                    String(data.downloadUrl).trim();

            } else {

                // Fallback for older Apps Script versions
                downloadUrl =
                    "https://drive.google.com/uc?export=download&id=" +
                    encodeURIComponent(documentId);
            }

            // Include resource key if available
            if (
                resourceKey &&
                !/[?&]resourcekey=/i.test(downloadUrl)
            ) {

                downloadUrl +=
                    "&resourcekey=" +
                    encodeURIComponent(resourceKey);
            }
        }


        /* =============================================
           EXTRACT CERTIFICATE CREATION TIMESTAMP
           ============================================= */

        const extractTimestamp = value =>

            String(value ?? "")
                .match(/Timestamp:\s*([^;\r\n]+)/i)?.[1]?.trim() || "";

        const timestamp =

            String(data.createdOn ?? "").trim() ||

            extractTimestamp(data.mergeStatus) ||

            extractTimestamp(data.mergedDocLink) ||

            extractTimestamp(data.mergedDocUrl) ||

            extractTimestamp(data.mergedDocId);


        /* =============================================
           HANDLE EMPLOYEE ID
           ============================================= */

        const employeeId =

            String(data.employeeId ?? "").trim() === documentId

                ? ""

                : data.employeeId;


        /* =============================================
           SAFE HTML DISPLAY
           ============================================= */

        const escapeHTML = value =>

            String(value ?? "").trim()

                .replace(/[&<>"']/g, ch => ({

                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#39;"

                })[ch]);


        /* =============================================
           HIDE ROWS WITH EMPTY DATA
           ============================================= */

        const createRow = (label, value) => {

            const text =
                String(value ?? "").trim();

            if (!text) {

                return "";

            }

            return `

                <tr>
                    <td>${label}</td>
                    <td>${escapeHTML(text)}</td>
                </tr>

            `;
        };


        /* =============================================
           EXISTING CERTIFICATE CARD DESIGN
           ============================================= */

        document.getElementById("result").innerHTML = `

        <div class="card">

            <div class="status">✓ CERTIFICATE VERIFIED</div>

            <table>

                ${createRow("Name", data.name)}

                ${createRow("Institute", data.institute)}

                ${createRow("Certificate Number", data.certificateNo)}

                ${createRow("Email", data.email)}

                ${createRow("Department", data.department)}

                ${createRow("Designation", data.designation)}

                ${createRow("Employee ID", employeeId)}

                ${createRow("Document ID", documentId)}

                ${createRow("Role", data.role)}

                ${createRow("Certificate Created On", timestamp)}

            </table>


            <div class="actions">


                <button class="btn"
                    onclick="alert('For any correction requests, please email isea@mnnit.ac.in. Your requested corrections will be made within 2–3 working days.')">

                    Request Correction

                </button>


                ${downloadUrl ? `

                    <a class="btn"
                       href="${escapeHTML(downloadUrl)}"
                       target="_blank"
                       rel="noopener noreferrer">

                        📥 Download Certificate

                    </a>

                ` : ''}


            </div>

        </div>

        `;


    } else {


        document.getElementById("result").innerHTML = `

            <div class="card">

                <div class="notfound">

                    ❌ Certificate Number Not Found

                </div>

            </div>

        `;

    }
}
}
