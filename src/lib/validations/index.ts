import { ZodError, type ZodTypeAny, type z } from "zod";

export interface ValidationFailure {
  ok: false;
  message: string;
  fieldErrors: Record<string, string[]>;
}

export interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function formatZodErrorTr(error: ZodError): ValidationFailure {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    const list = fieldErrors[key] ?? [];
    if (!list.includes(issue.message)) {
      list.push(issue.message);
    }
    fieldErrors[key] = list;
  }

  const firstMessage =
    error.issues[0]?.message ??
    "Gönderilen bilgilerde eksik veya hatalı alanlar var. Lütfen kontrol edin.";

  return {
    ok: false,
    message: firstMessage,
    fieldErrors,
  };
}

export function validateWithZod<S extends ZodTypeAny>(
  schema: S,
  input: unknown,
): ValidationResult<z.output<S>> {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  return formatZodErrorTr(parsed.error);
}

export * from "./enums";
export * from "./schemas";
export * from "./auth";
export * from "./item-ai";
export * from "./discovery";
export * from "./borrow";
export * from "./messaging";
export * from "./moderation";
