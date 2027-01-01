import {checkDatabase, listDatasetNames, uploadDataset} from "./api.js?v=26";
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

const dbStatus = document.getElementById("db_status");
async function updateDatabaseStatus() {
    const connected = await checkDatabase().catch(() => false);
    if (dbStatus.dataset.connected !== String(connected)) {
        dbStatus.dataset.connected = String(connected);
        dbStatus.textContent = connected ? "Connected" : "Disconnected";
        if (connected) {
            refreshDatasetDropdown().catch(error => console.warn("Dataset list unavailable.", error));
        }
    }
    setTimeout(updateDatabaseStatus, 5000);
}
updateDatabaseStatus();
