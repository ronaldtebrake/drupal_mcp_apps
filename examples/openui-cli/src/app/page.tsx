import RendererDemo from "@/components/renderer-demo";

export const dynamic = "force-dynamic";

export default function Page() {
  return <RendererDemo liveEnabled={Boolean(process.env.THESYS_API_KEY && process.env.OPENUI_MODEL)} />;
}
