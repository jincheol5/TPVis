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
        const response = await fetch("http://127.0.0.1:8000/upload_dataset", {
            method: "POST",
            body: files
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(typeof result.detail === "string" ? result.detail : "Upload failed.");
        }
        const existing = Array.from(document.getElementById("dataset_select").options,
            option => option.value).filter(Boolean);
        update_dataset_dropdown([...new Set([...existing, result.dataset_name])], result.dataset_name);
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

function update_dataset_dropdown(dataset_list, selected_dataset){
    const dataset_select=document.getElementById("dataset_select");

    // 1. 기존 옵션 초기화
    dataset_select.innerHTML="";

    // 2. 기본 옵션 추가
    const default_option=document.createElement("option");
    default_option.value="";
    default_option.disabled=true;
    default_option.textContent="Select Dataset";
    dataset_select.appendChild(default_option);

    // 3. datasets로 옵션 생성
    dataset_list.forEach((name)=>{
        const option=document.createElement("option");
        option.value=name;
        option.textContent=name;
        dataset_select.appendChild(option);
    });

    dataset_select.value = selected_dataset ?? "";
}
