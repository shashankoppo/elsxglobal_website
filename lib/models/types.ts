/**
 * IR-model style entity contract. Definitions live in code so desks,
 * permissions, and bus events can be extended without inventing a new table map.
 */

export type ModelFieldType =
  | 'uuid'
  | 'text'
  | 'integer'
  | 'paise'
  | 'boolean'
  | 'timestamptz'
  | 'json'
  | 'enum';

export type ModelField = {
  name: string;
  type: ModelFieldType;
  required?: boolean;
  readonly?: boolean;
  enumValues?: readonly string[];
  relation?: { model: string; field: string };
};

export type ModelPermission = {
  read: string;
  write: string;
  create?: string;
  unlink?: string;
};

export type IrModel = {
  id: string;
  label: string;
  table: string;
  description: string;
  recName: string;
  fields: readonly ModelField[];
  permissions: ModelPermission;
  surfaces: ReadonlyArray<'admin' | 'portal' | 'reseller'>;
  href?: { admin?: string; portal?: string; reseller?: string };
};
