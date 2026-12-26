export { passwordIssue } from "@ad-auth/core";

export const PASSWORD_HINT = "8 to 64 characters, with a letter and a number.";
export { localizedPasswordIssue } from "./manage-errors";
export const PASSWORD_MAX_LENGTH = 64;
export const PASSWORD_RULES = "minlength: 8; maxlength: 64;";
