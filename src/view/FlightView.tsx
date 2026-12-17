"use client";

import { useEffect, useRef } from "react";
import { checkBoxes, launchThreshold, tick } from "../sim/flight";
import { resolution } from "./shadowMap";
import { createCamera } from "./camera";
import { createScene, type ViewProps } from "./scene";
import { vertex, fragment } from "./shaders";

export default function FlightView({ session, onReady, onError }: ViewProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl) {
      onError();
      return;
    }

    let dispose: (() => void) | undefined;
    // Let the loading screen paint before building the environment.
    const handle = requestAnimationFrame(() => {
      try {
        dispose = startRenderer(gl, canvas, session);
        onReady();
      } catch (error) {
        console.error("Could not start the flight view", error);
        onError();
      }
    });
    canvas.addEventListener("webglcontextlost", onError);
    return () => {
      cancelAnimationFrame(handle);
      canvas.removeEventListener("webglcontextlost", onError);
      dispose?.();
    };
  }, [session, onReady, onError]);
  return <canvas ref={ref} aria-label="3D flight view" />;
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create a WebGL program");
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const sh = gl.createShader(type);
      if (!sh) throw new Error("Could not create a shader");
      gl.shaderSource(sh, "#version 300 es\n" + source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const reason = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error(reason ?? "Shader compilation failed");
      }
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "Shader linking failed");
    }
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

function startRenderer(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, session: ViewProps["session"]) {
  const scene = createScene(session.craft, session.flight.location);
  const program = createProgram(gl);
  gl.useProgram(program);
  const crashUniform = gl.getUniformLocation(program, "crash");
  const brokenArms = gl.getUniformLocation(program, "brokenArms");
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, scene.data, gl.STATIC_DRAW);
  for (const [name, size, offset] of [
    ["position", 3, 0],
    ["pigment", 3, 12],
    ["kind", 1, 24],
  ] as const) {
    const loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 28, offset);
  }
  const uniforms = ["eye", "aircraft", "attitude", "view", "environment"].map((n) =>
    gl.getUniformLocation(program, n),
  );
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, resolution, resolution, 0, gl.RED, gl.UNSIGNED_BYTE, scene.shade);
  gl.uniform1i(gl.getUniformLocation(program, "shade"), 0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  session.hit = checkBoxes(scene.obstacles);
  const camera = createCamera();
  let last = performance.now(),
    handle = 0;
  let lastFlight: typeof session.flight | null = null;
  let lastCamera = "";
  function render(now: number) {
    handle = requestAnimationFrame(render);
    const dpr = Math.min(1.55, window.devicePixelRatio);
    const width = Math.round(canvas.clientWidth * dpr),
      h = Math.round(canvas.clientHeight * dpr);
    if (width !== canvas.width || h !== canvas.height) {
      canvas.width = width;
      canvas.height = h;
      gl.viewport(0, 0, width, h);
    } else if (
      session.paused ||
      (lastFlight === session.flight && session.flight.crash?.settled) ||
      (lastFlight === session.flight &&
        session.flight.mode === "parked" &&
        !session.keys.size &&
        session.pad.throttle <= launchThreshold &&
        session.touch.throttle <= launchThreshold &&
        lastCamera === session.camera + session.time + session.weather &&
        Math.abs(session.light - Number(session.time === "Night")) < 0.001 &&
        session.flight.warningTime <= 0)
    ) {
      last = now;
      return;
    }
    const delta = (now - last) / 1000;
    tick(session, delta);
    const state = camera(session, width / h, delta);
    const f = session.flight;
    lastFlight = f.mode === "parked" || f.crash?.settled ? f : null;
    lastCamera = session.camera + session.time + session.weather;
    last = now;
    gl.uniform3fv(uniforms[0], state.eye);
    gl.uniform4fv(uniforms[1], state.aircraft);
    gl.uniform4fv(uniforms[2], state.attitude);
    gl.uniform4fv(uniforms[3], state.view);
    gl.uniform4fv(uniforms[4], state.environment);
    const impact = f.crash;
    gl.uniform1i(brokenArms, impact?.brokenArms ?? 0);
    if (impact) {
      const clearance = impact.age > 0 && f.vy === 0 ? 0 : f.y - state.aircraft[3];
      gl.uniform4f(crashUniform, impact.age, impact.startY - f.y, clearance, impact.speed);
    } else gl.uniform4f(crashUniform, 0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, scene.data.length / 7);
  }
  render(last);
  return () => {
    cancelAnimationFrame(handle);
    gl.useProgram(null);
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    session.hit = null;
  };
}
