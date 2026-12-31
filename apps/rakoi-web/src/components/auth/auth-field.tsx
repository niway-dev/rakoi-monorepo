import { Field, FieldError, FieldLabel, Input } from "@rakoi/web-ui/v2";

/** The part of a TanStack Form field this input needs. */
interface TextFieldApi {
  name: string;
  state: { value: string; meta: { errors: Array<{ message?: string } | undefined> } };
  handleBlur: () => void;
  handleChange: (value: string) => void;
}

interface AuthFieldProps {
  field: TextFieldApi;
  label: string;
  type?: "text" | "email" | "password";
}

export function AuthField({ field, label, type = "text" }: AuthFieldProps) {
  const { errors } = field.state.meta;

  return (
    <Field name={field.name} invalid={errors.length > 0}>
      <FieldLabel>{label}</FieldLabel>
      <Input
        id={field.name}
        name={field.name}
        type={type}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
      />
      <FieldError errors={errors} />
    </Field>
  );
}
