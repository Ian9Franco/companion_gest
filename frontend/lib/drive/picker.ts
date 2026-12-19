// Solo el titular necesita el selector de Google para autorizar un recurso.
type PickerConfig = { token: string; key: string; appId: string };
type Pick = { action: string; docs?: { id: string }[] };
type PickerApi = {
  DocsView: new () => {
    setIncludeFolders(v: boolean): void;
    setSelectFolderEnabled(v: boolean): void;
    setMimeTypes(m: string): void;
  };
  PickerBuilder: new () => {
    addView(view: unknown): void;
    setOAuthToken(t: string): void;
    setAppId(id: string): void;
    setDeveloperKey(key: string): void;
    setCallback(fn: (result: Pick) => void): void;
    setLocale(l: string): void;
    build(): { setVisible(value: boolean): void; dispose(): void };
  };
};
type GoogleWindow = Window & {
  gapi?: { load: (module: string, options: object) => void };
  google?: { picker?: PickerApi };
};

async function loadPicker() {
  const w = window as GoogleWindow;
  if (!w.gapi)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://apis.google.com/js/api.js";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("No se pudo cargar el selector de Google."));
      document.head.appendChild(script);
    });
  if (!w.google?.picker)
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("Google Picker no está disponible."));
      w.gapi!.load("picker", { callback: resolve, onerror: fail, timeout: 15000, ontimeout: fail });
    });
  return w.google!.picker!;
}
export async function choose(dialog: HTMLDialogElement | null, config: PickerConfig, folder: boolean) {
  const picker = await loadPicker();
  const view = new picker.DocsView();
  view.setIncludeFolders(true);
  view.setSelectFolderEnabled(folder);
  if (folder) view.setMimeTypes("application/vnd.google-apps.folder");
  const builder = new picker.PickerBuilder();
  builder.setLocale("es");
  builder.setDeveloperKey(config.key);
  builder.setAppId(config.appId);
  builder.setOAuthToken(config.token);
  builder.addView(view);
  // El diálogo nativo pertenece a la capa superior, por encima del iframe del selector.
  dialog?.close();
  try {
    return await new Promise<string | undefined>((resolve) => {
      builder.setCallback((data) => {
        if (data.action === "picked" || data.action === "cancel") {
          widget.dispose();
          resolve(data.docs?.[0]?.id);
        }
      });
      const widget = builder.build();
      widget.setVisible(true);
    });
  } finally {
    if (dialog?.isConnected) dialog.showModal();
  }
}
