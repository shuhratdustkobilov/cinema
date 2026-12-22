import test from "node:test";
import assert from "node:assert/strict";
import { artworkTone } from "../src/components/artworkTone.ts";

const sample = (...pixels) => artworkTone(new Uint8ClampedArray(pixels.flat()));

test("different scenes retain their dominant hue with a dark background", () => {
  assert.equal(sample([255, 0, 0, 255]), "#360a0a");
  assert.equal(sample([0, 0, 255, 255]), "#0a0a36");
  assert.equal(sample([255, 255, 255, 255]), "#363636");
});

test("transparent and black borders do not overpower the image", () => {
  assert.equal(sample([0, 0, 0, 255], [255, 0, 0, 0], [0, 100, 0, 255]), "#0a360a");
  assert.equal(sample([0, 0, 0, 255]), null);
});

test("nearby hues outweigh one bright accent", () => {
  assert.equal(sample([0, 0, 90, 255], [0, 0, 92, 255], [255, 0, 0, 255]), "#0a0a36");
});
