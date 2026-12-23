import { checkUnseen } from "./check-unseen.js";

checkUnseen("c", [
  ["repeated_queries", "blocking"],
  ["rotate_image", "blocking"],
  ["ten_channels", "array padding"],
  ["volume_middle", null],
  ["volume_middle", "loop interchange", 8192],
  ["matmul_jki", null],
  ["matmul_jki", "loop interchange", 8192],
]);
