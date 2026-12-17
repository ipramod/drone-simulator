import { useEffect, useRef } from "react";
import { lakeEdge, random, roadX } from "../sim/terrain";
import { boundary, locations, mapExtent, river, room, type LocationId } from "../sim/locations";
import { cityPlan } from "../view/cityPlan";
import { furniture } from "../view/indoor";
import { houses, villages } from "../view/landscape";
import type { Readings } from "../sim/flight";

function label(ctx: CanvasRenderingContext2D, name: string, x: number, z: number) {
  ctx.textAlign = "center";
  ctx.font = "bold 26px sans-serif";
  ctx.strokeStyle = "#132333";
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.fillStyle = "white";
  ctx.strokeText(name, x, z);
  ctx.fillText(name, x, z);
}

function drawMetro(ctx: CanvasRenderingContext2D, large: boolean) {
  const { lots, blocks, trees, districts, boats } = cityPlan();
  const { west, east, crossings } = river;
  ctx.fillStyle = "#f2ead9";
  ctx.fillRect(-mapExtent, -mapExtent, mapExtent * 2, mapExtent * 2);
  for (const { x, z, park } of lots) {
    ctx.fillStyle = park ? "#9bbd72" : "#d4c7b3";
    ctx.fillRect(x - 9.5, z - 9.5, 19, 19);
  }
  for (const { x, z, w, d, h } of blocks) {
    ctx.fillStyle = h > 24 ? "#6d8496" : "#a79387";
    ctx.fillRect(x - w / 2, z - d / 2, w, d);
  }
  ctx.fillStyle = "#429ac0";
  ctx.fillRect(west, -mapExtent, east - west, mapExtent * 2);
  for (const z of crossings) {
    ctx.fillStyle = "#596779";
    ctx.fillRect(west, z - 4, east - west, 8);
    ctx.fillStyle = "#faf2dc";
    ctx.fillRect(west, z - 2.8, east - west, 5.6);
  }
  ctx.fillStyle = "white";
  for (const { x, z } of boats) ctx.fillRect(x - 2, z - 6, 4, 12);
  ctx.fillStyle = "#9cbd73";
  ctx.fillRect(-21, -93, 66, 114);
  ctx.fillStyle = "#f7e7c7";
  ctx.fillRect(-7, -93, 14, 114);
  ctx.fillRect(-21, -52, 66, 12);
  ctx.fillStyle = "#488357";
  for (const tree of trees) {
    ctx.beginPath();
    ctx.arc(tree.x, tree.z, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#37516d";
  ctx.fillRect(-8, -65, 16, 6);
  for (const x of [-14, 14]) ctx.fillRect(x - 6, -70, 12, 16);
  for (const { x, z, name } of districts) {
    ctx.fillStyle = "#dacdb4";
    ctx.fillRect(x - 45, z - 45, 90, 90);
    if (name === "Cricket ground" || name === "Sky tower") {
      ctx.fillStyle = "#65935f";
      ctx.beginPath();
      ctx.arc(x, z, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#546677";
      ctx.stroke();
      ctx.fillStyle = name === "Sky tower" ? "#385571" : "#ead79a";
      ctx.fillRect(x - 5, z - 11, 10, 22);
    } else if (name === "Rail station") {
      ctx.fillStyle = "#416688";
      for (const j of [-14, 0, 14]) ctx.fillRect(x + j - 2, z - 40, 4, 80);
    } else {
      ctx.fillStyle = "#bd6442";
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) ctx.fillRect(x + i * 12 - 4, z + j * 12 - 4, 8, 8);
    }
    if (large) label(ctx, name, x, z - 55);
  }
  if (large) label(ctx, "Skybridge", 0, -90);
}

function mapTexture(location: LocationId, large: boolean) {
  const map = document.createElement("canvas");
  const inside = location === "indoor";
  const extent = inside ? room.halfSize : mapExtent;
  map.width = map.height = inside ? 800 : extent * 3;
  const ctx = map.getContext("2d")!;
  const px = map.width / (2 * extent);
  ctx.translate(map.width / 2, map.height / 2);
  ctx.scale(px, px);
  if (inside) {
    ctx.fillStyle = "#dfc199";
    ctx.fillRect(-extent, -extent, 2 * extent, 2 * extent);
    for (const { type, x, z, w, d } of furniture) {
      ctx.fillStyle = type === "sofa" ? "#206574" : type === "plant" ? "#508044" : "#8a5f47";
      ctx.fillRect(x - w / 2, z - d / 2, w, d);
    }
  } else {
    if (location === "alpine") {
      drawValley(ctx, random(54));
      if (large) {
        label(ctx, "Lake", -40, -92);
        for (const v of villages) label(ctx, "Village", v.x, v.z - 42);
      }
    } else drawMetro(ctx, large);
    ctx.strokeStyle = "#ab482e";
    ctx.lineWidth = large ? 4 : 1;
    ctx.strokeRect(-boundary, -boundary, 2 * boundary, 2 * boundary);
  }
  return map;
}

function drawValley(ctx: CanvasRenderingContext2D, rand: () => number) {
  ctx.fillStyle = "#a6bf7c";
  ctx.fillRect(-mapExtent, -mapExtent, mapExtent * 2, mapExtent * 2);
  for (let i = 0; i < 5500; i++) {
    const x = (rand() * 2 - 1) * mapExtent,
      z = (rand() * 2 - 1) * mapExtent;
    ctx.fillStyle = i % 2 ? "#91b772" : "#6ba06c";
    ctx.beginPath();
    ctx.ellipse(x, z, rand() * 15, rand() * 13, rand() * 7, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < 10000; i++) {
    const x = (rand() * 2 - 1) * mapExtent,
      z = (rand() * 2 - 1) * mapExtent;
    if (Math.hypot(x, z) < 8) continue;
    ctx.fillStyle = i % 2 ? "#5b905c" : "#468163";
    ctx.beginPath();
    ctx.arc(x, z, rand() * 2 + 0.3, 0, 7);
    ctx.fill();
  }
  for (let x = -100; x < 24; x += 0.5)
    for (let z = -116; z < 6; z += 0.5) {
      const d = lakeEdge(x, z);
      if (d > 1.5) continue;
      ctx.fillStyle = d > 0 ? "#e5d5a1" : d > -2 ? "#75d1d2" : d > -6 ? "#55b8cc" : "#429ac0";
      ctx.fillRect(x, z, 0.6, 0.6);
    }
  function line(points: number[][], width: number, color: string) {
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(x, z);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
  const road = Array.from({ length: mapExtent * 2 + 1 }, (_, i) => [roadX(i - mapExtent), i - mapExtent]);
  line(road, 6, "#868477");
  line(road, 4.4, "#f7f0da");
  for (const [x, z, w, h] of houses) {
    ctx.fillStyle = "#645747";
    ctx.fillRect(x - w / 2 - 0.5, z - h / 2 - 0.5, w + 1, h + 1);
    ctx.fillStyle = "#d98555";
    ctx.fillRect(x - w / 2, z - h / 2, w, h);
  }
}

function drawMarkers(ctx: CanvasRenderingContext2D, location: LocationId, scale: number) {
  const checkpoint = locations[location].checkpoint;
  ctx.save();
  const size = 4 / scale;
  ctx.scale(size, size);
  ctx.fillStyle = "#414950";
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 5px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("H", 0, 1.8);
  ctx.beginPath();
  ctx.arc(checkpoint.x / size, checkpoint.z / size, 3, 0, 7);
  ctx.fillStyle = "#ffca3c";
  ctx.fill();
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = "#283649";
  ctx.stroke();
  ctx.restore();
}

export function MapView({ stats, large = false }: { stats: Readings; large?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const texture = useRef<HTMLCanvasElement | null>(null);
  const { x, z, heading, location } = stats;
  useEffect(() => {
    texture.current = mapTexture(location, large);
  }, [location, large]);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    if (!texture.current) return;
    const inside = location === "indoor";
    const extent = inside ? room.halfSize : mapExtent;
    const c = large ? 400 : 200;
    const s = large || inside ? c / extent : 4;
    ctx.save();
    ctx.translate(c, c);
    ctx.scale(s, s);
    if (!large && !inside) ctx.translate(-x, -z);
    ctx.drawImage(texture.current, -extent, -extent, extent * 2, extent * 2);
    drawMarkers(ctx, location, s);
    ctx.translate(x, z);
    ctx.rotate((heading * Math.PI) / 180);
    ctx.scale(1 / s, 1 / s);
    ctx.fillStyle = "#ffcd3c";
    ctx.strokeStyle = "#242932";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.lineTo(21, 21);
    ctx.lineTo(0, 12);
    ctx.lineTo(-21, 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [x, z, heading, large, location]);
  const size = large ? 800 : 400;
  return (
    <canvas
      width={size}
      height={size}
      ref={ref}
      aria-label={"Map of " + locations[location].name + " with current position"}
    />
  );
}
