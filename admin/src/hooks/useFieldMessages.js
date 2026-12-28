import { useEffect } from "react";

// One look for every wrong field: a red message under it, the same on every form. It builds on the browser's own
// rules (required, min, max, type, pattern), so no form needs extra code and nothing new is allowed through.
const words = (field) => {
  const { validity } = field;
  if (validity.valueMissing) return field.type === "checkbox" ? "Tick this box to continue." : "Fill in this field.";
  if (validity.rangeUnderflow) return `Enter ${field.min} or more.`;
  if (validity.rangeOverflow) return `Enter ${field.max} or less.`;
  if (validity.typeMismatch && field.type === "email") return "Enter a valid email address.";
  if (validity.typeMismatch && field.type === "url") return "Enter a full web address, starting with https://.";
  return field.validationMessage;
};

export default function useFieldMessages() {
  useEffect(() => {
    const notes = new Map(); // field -> its message
    const typed = new WeakSet();
    let quiet = false; // true while we check one field, so focus is not pulled back to it
    let count = 0;

    const clear = (field) => {
      const note = notes.get(field);
      if (!note) return;
      note.remove();
      notes.delete(field);
      field.removeAttribute("aria-invalid");
      const rest = (field.getAttribute("aria-describedby") ?? "").split(" ").filter((id) => id && id !== note.id);
      if (rest.length) field.setAttribute("aria-describedby", rest.join(" "));
      else field.removeAttribute("aria-describedby");
    };
    const show = (field) => {
      let note = notes.get(field);
      if (!note) {
        note = document.createElement("span");
        note.className = "field-error";
        note.id = `field-error-${(count += 1)}`;
        (field.type === "checkbox" || field.type === "radio" ? field.closest("label") ?? field : field).insertAdjacentElement("afterend", note);
        notes.set(field, note);
        field.setAttribute("aria-describedby", `${field.getAttribute("aria-describedby") ?? ""} ${note.id}`.trim());
      }
      note.textContent = words(field);
      field.setAttribute("aria-invalid", "true");
    };

    const onInvalid = (event) => {
      event.preventDefault(); // our message replaces the browser's pop-up
      const field = event.target;
      show(field);
      // Sending a form: go to the first wrong field.
      if (!quiet && field.form?.querySelector(":invalid:not(fieldset)") === field) field.focus();
    };
    const onInput = (event) => {
      const field = event.target;
      typed.add(field);
      if (!notes.has(field)) return;
      if (field.validity.valid) clear(field);
      else show(field);
    };
    const onLeave = (event) => {
      const field = event.target;
      if (!typed.has(field) || !field.willValidate) return;
      quiet = true;
      if (field.checkValidity()) clear(field);
      quiet = false;
    };

    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("focusout", onLeave, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("focusout", onLeave, true);
      [...notes.keys()].forEach(clear);
    };
  }, []);
}
