export type RememberedControls = {
  smtp_host?: string;
  smtp_port?: number;
  smtp_user?: string;
  smtp_pass?: string;
  smtp_from?: string;
  smtp_sender_name?: string;
  guacamole_public_url?: string;
};

let remembered: RememberedControls = {};

export function rememberPlatformControls(value: RememberedControls): void {
  remembered = value;
}

export function rememberedPlatformControls(): RememberedControls {
  return remembered;
}
