import {checkDatabase, connectDatabase, listDatasetNames, uploadDataset} from "./api.js?v=27";
const uploadDialog = document.getElementById("upload_dialog");
const uploadForm = document.getElementById("upload_form");
const uploadError = document.getElementById("upload_error");
const cancelUpload = document.getElementById("cancel_upload");
const submitUpload = document.getElementById("submit_upload");

document.getElementById("open_upload").addEventListener("click", () => uploadDialog.showModal());
cancelUpload.addEventListener("click", () => uploadDialog.close());
uploadDialog.addEventListener("cancel", (event) => {
    if (submitUpload.disabled) event.preventDefault();
});
uploadDialog.addEventListener("close", () => {
    uploadForm.reset();
    uploadError.hidden = true;
});

uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitUpload.disabled) return;

    const files = new FormData(uploadForm);
    for (const input of uploadForm.querySelectorAll('input[type="file"]')) {
        const file = input.files[0];
        if (!file) {
            files.delete(input.name);
            continue;
        }
        const extensions = input.accept.split(",");
        if (!extensions.some(extension => file.name.toLowerCase().endsWith(extension))) {
            uploadError.textContent = `${input.name} accepts ${extensions.join(", ")} files.`;
            uploadError.hidden = false;
            input.focus();
            return;
        }
    }
    uploadError.hidden = true;
    submitUpload.disabled = true;
    cancelUpload.disabled = true;
    submitUpload.textContent = "Uploading…";

    try {
        await uploadDataset(files);
        const name = files.get("dataset_name");
        await refreshDatasetDropdown(name);
        uploadDialog.close();
    } catch (error) {
        uploadError.textContent = error instanceof TypeError
            ? "Could not reach the TPVis API."
            : error.message;
        uploadError.hidden = false;
    } finally {
        submitUpload.disabled = false;
        cancelUpload.disabled = false;
        submitUpload.textContent = "Upload Dataset";
    }
});

let refreshVersion = 0;
async function refreshDatasetDropdown(selectedName) {
    const version = ++refreshVersion;
    const names = await listDatasetNames();
    if (version !== refreshVersion) return;
    const select = document.getElementById("dataset_select");
    const previous = select.value;
    const options = [new Option("Select Dataset", "")];
    options[0].disabled = true;
    for (const name of new Set(names)) options.push(new Option(name, name));
    select.replaceChildren(...options);
    select.value = previous;
    if (selectedName !== undefined) {
        const uploaded = options.find(option => option.value === selectedName);
        if (!uploaded) throw new Error("The uploaded dataset was not found in the server list.");
        select.value = uploaded.value;
        select.dispatchEvent(new Event("change"));
    }
}

const dbForm = document.getElementById("db_connect");
const dbPort = document.getElementById("db_port");
const dbButton = dbForm.querySelector("button");
const dbStatus = document.getElementById("db_status");
const datasets = document.getElementById("dataset_select");
const upload = document.getElementById("open_upload");
let pollTimer, connectionVersion = 0, activePort = null;

function setConnection(connected, port) {
    const label = connected === null ? "Checking connection" : connected ? "Connected" : "Disconnected";
    dbStatus.title = port ? label + " · localhost:" + port : label;
    dbStatus.setAttribute("aria-label", dbStatus.title);
    dbStatus.dataset.connected = String(connected);
    datasets.disabled = upload.disabled = !connected;
}

function clearDatasets() {
    refreshVersion++;
    datasets.options.length = 1;
    datasets.value = "";
    datasets.dispatchEvent(new Event("change"));
}

async function updateDatabaseStatus(connect = false) {
    clearTimeout(pollTimer);
    const version = ++connectionVersion;
    const wasConnected = dbStatus.dataset.connected === "true";
    const port = dbPort.valueAsNumber;
    if (connect) {
        dbButton.disabled = dbPort.disabled = true;
        setConnection(null, port);
        clearDatasets();
    }
    const result = await (connect ? connectDatabase(port) : checkDatabase()).catch(() => null);
    if (version !== connectionVersion) return;
    dbButton.disabled = dbPort.disabled = false;
    const connected = result?.connected === true;
    if (result?.port && !connect && result.port !== activePort) {
        if (activePort !== null) clearDatasets();
        dbPort.value = result.port;
    }
    const changed = result?.port !== activePort;
    if (connected) activePort = result.port;
    setConnection(connected, result?.port ?? port);
    if (connected && (connect || !wasConnected || changed)) {
        refreshDatasetDropdown().catch(error => console.warn("Dataset list unavailable.", error));
    }
    if (connect && !connected) return;
    pollTimer = setTimeout(updateDatabaseStatus, 5000);
}

dbPort.oninput = () => {
    clearTimeout(pollTimer);
    connectionVersion++;
    setConnection(false, dbPort.valueAsNumber);
};
dbForm.onsubmit = event => {
    event.preventDefault();
    if (!dbButton.disabled) updateDatabaseStatus(true);
};
updateDatabaseStatus();
