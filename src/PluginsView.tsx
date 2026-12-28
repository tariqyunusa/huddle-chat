import ConnectorsSettings from "./ConnectorsSettings";

export default function PluginsView() {
  return (
    <section className="min-h-0 w-full flex-1 overflow-y-auto overscroll-contain px-5 py-8 sm:px-[8%] lg:px-[12%]">
      <h1 className="mb-5 text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
        Plugins
      </h1>
      <ConnectorsSettings />
    </section>
  );
}
