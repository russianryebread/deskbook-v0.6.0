import tailwind from "@tailwindcss/vite";
export default {
  resolve: { alias: { "@": import.meta.dirname + "/src" } },
  plugins: [tailwind()],
  publicDir: false,
  build: { outDir: "public/build" },
};
