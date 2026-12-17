import("./dist/index.mjs").catch((error) => {
  console.error("Failed to start the INNDOS API.", error);
  process.exit(1);
});
