import { z, type ZodErrorMap } from "zod";

/**
 * Messages de validation par défaut en français (traduits ensuite en anglais par t() si besoin).
 * Sans cela, zod renvoie ses messages anglais (« String must contain at least 2 character(s) »).
 */
const frErrorMap: ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case "too_small":
      if (issue.type === "string") return { message: Number(issue.minimum) <= 1 ? "Ce champ est obligatoire." : `${issue.minimum} caractères minimum.` };
      if (issue.type === "array") return { message: `Au moins ${issue.minimum}.` };
      return { message: `Au moins ${issue.minimum}.` };
    case "too_big":
      if (issue.type === "string") return { message: `${issue.maximum} caractères maximum.` };
      return { message: `${issue.maximum} maximum.` };
    case "invalid_type":
      return { message: issue.received === "undefined" || issue.received === "null" ? "Ce champ est obligatoire." : "Valeur invalide." };
    case "invalid_string":
      return { message: issue.validation === "email" ? "Email invalide." : "Format invalide." };
    case "invalid_enum_value":
    case "invalid_literal":
      return { message: "Choix invalide." };
    case "invalid_date":
      return { message: "Date invalide." };
    default:
      return { message: ctx.defaultError === "Required" ? "Ce champ est obligatoire." : "Valeur invalide." };
  }
};

z.setErrorMap(frErrorMap);
