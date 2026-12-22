// Globo de la página de cotización: marca origen y destino, traza la ruta y un jet la recorre.
import { useEffect, useRef, useState } from 'react';

export type Spot = { code: string; lat: number; lng: number };
type Props = { from: Spot | null; to: Spot | null; roundTrip: boolean; label: string };

// Jet ejecutivo sencillo: 1 unidad de largo, morro hacia +Z y techo hacia +Y
function buildJet(T: any) {
  const jet = new T.Group();
  const white = new T.MeshPhongMaterial({ color: 0xffffff, emissive: 0x59626f, shininess: 60, side: T.DoubleSide });
  const dark = new T.MeshPhongMaterial({ color: 0x2b4a6f, emissive: 0x16283f, shininess: 40, side: T.DoubleSide });
  const add = (g: any, m: any, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    jet.add(mesh);
  };
  const plate = (pts: number[][], depth: number) => {
    const s = new T.Shape(pts.map(([a, b]) => new T.Vector2(a, b)));
    return new T.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  };

  const profile = [[0, 0.5], [0.018, 0.48], [0.04, 0.42], [0.056, 0.33], [0.06, 0.2], [0.06, -0.15], [0.05, -0.3], [0.028, -0.43], [0, -0.5]];
  add(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)).reverse(), 20).rotateX(Math.PI / 2), white);
  add(new T.SphereGeometry(0.034, 14, 10).scale(1, 0.7, 1.7), dark, 0, 0.034, 0.37);
  for (const side of [1, -1]) {
    add(plate([[0, 0.12], [side * 0.46, -0.15], [side * 0.47, -0.21], [0, -0.13]], 0.012).rotateX(Math.PI / 2), white, 0, -0.022, 0);
    add(plate([[0, 0], [0, 0.09], [side * 0.012, 0.09], [side * 0.012, 0]], 0.055), dark, side * 0.462, -0.03, -0.21);
    add(plate([[0, -0.4], [side * 0.18, -0.48], [side * 0.18, -0.52], [0, -0.5]], 0.01).rotateX(Math.PI / 2), white, 0, 0.18, 0);
    add(new T.CylinderGeometry(0.03, 0.024, 0.17, 14).rotateX(Math.PI / 2), dark, side * 0.09, 0.03, -0.25);
  }
  add(plate([[-0.28, 0.03], [-0.42, 0.18], [-0.52, 0.18], [-0.47, 0.02]], 0.012).rotateY(-Math.PI / 2), white, 0.006, 0, 0);
  return jet;
}

export default function QuoteGlobe({ from, to, roundTrip, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<{ update: (p: Omit<Props, 'label'>) => void } | null>(null);
  const latest = useRef({ from, to, roundTrip });
  const [state, setState] = useState<'loading' | 'ready' | 'off'>('loading');

  useEffect(() => {
    latest.current = { from, to, roundTrip };
    api.current?.update(latest.current);
  }, [from, to, roundTrip]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let globe: any;
    let ro: ResizeObserver | undefined;
    let io: IntersectionObserver | undefined;
    let raf = 0;
    let disposed = false;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    (async () => {
      const [{ default: Globe }, T, { default: flat }, topo, { mesh }] = await Promise.all([
        import('globe.gl'),
        import('three') as Promise<any>,
        import('../globe-dots.json'),
        import('world-atlas/countries-110m.json') as Promise<any>,
        import('topojson-client'),
      ]);
      if (disposed) return;

      const dots: { lat: number; lng: number }[] = [];
      for (let i = 0; i < flat.length; i += 2) dots.push({ lat: flat[i], lng: flat[i + 1] });

      globe = new (Globe as any)(el, { animateIn: !reduce })
        .backgroundColor('rgba(0,0,0,0)')
        .showAtmosphere(true)
        .atmosphereColor('#9fb3cf')
        .atmosphereAltitude(0.12)
        .globeMaterial(new T.MeshPhongMaterial({ color: 0x131b27, emissive: 0x070b12, shininess: 14 }))
        .pointsMerge(true)
        .pointsData(dots)
        .pointColor(() => 'rgba(190,204,224,0.62)')
        .pointAltitude(0.002)
        .pointRadius(0.2)
        .ringColor(() => (t: number) => `rgba(255,255,255,${0.85 * (1 - t)})`)
        .ringPropagationSpeed((d: any) => d.r * 0.4)
        .ringMaxRadius('r')
        .ringRepeatPeriod(reduce ? 0 : 2400)
        .htmlAltitude(0.004)
        .htmlElement((d: any) => {
          const n = document.createElement('div');
          n.style.cssText = 'pointer-events:none;color:#fff;font:600 14px/1 var(--font-sans);letter-spacing:.02em;text-shadow:0 1px 8px #0b121c,0 0 3px #0b121c';
          const dot = document.createElement('span');
          dot.style.cssText = 'position:absolute;left:-5px;top:-5px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgb(255 255 255 / .22)';
          const code = document.createElement('span');
          code.textContent = d.code;
          code.style.cssText = `position:absolute;top:-7px;${d.side === 'l' ? 'right:16px' : 'left:16px'}`;
          n.append(dot, code);
          return n;
        });

      const scene = globe.scene();
      scene.children.filter((c: any) => c.type?.includes('Light')).forEach((l: any) => scene.remove(l));
      scene.add(new T.AmbientLight(0xffffff, 1.1));
      const sun = new T.DirectionalLight(0xffffff, 1.5);
      sun.position.set(-1, 1, 1);
      scene.add(sun);

      const R = globe.getGlobeRadius();
      const vec = (p: { lat: number; lng: number }, alt = 0) => {
        const c = globe.getCoords(p.lat, p.lng, alt);
        return new T.Vector3(c.x, c.y, c.z);
      };

      // Fronteras
      const border: any[] = [];
      for (const line of (mesh as any)(topo.default, topo.default.objects.countries).coordinates) {
        for (let i = 1; i < line.length; i++) border.push(vec({ lng: line[i - 1][0], lat: line[i - 1][1] }, 0.003), vec({ lng: line[i][0], lat: line[i][1] }, 0.003));
      }
      scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(border), new T.LineBasicMaterial({ color: 0x9fb3cf, transparent: true, opacity: 0.28 })));

      // Ruta: línea tenue completa, estela brillante detrás del jet y el jet
      const route = new T.Group();
      scene.add(route);
      const jet = buildJet(T);
      jet.visible = false;
      scene.add(jet);

      const SEG = 160;
      const SIDES = 6;
      let flight: null | { at: (t: number) => any; trail: any; size: number; time: number; began: number; both: boolean } = null;

      const controls = globe.controls();
      controls.enableZoom = false;
      controls.enablePan = false;
      controls.autoRotateSpeed = 0.4;
      // En el teléfono, deslizar en vertical sobre el globo sigue moviendo la página
      globe.renderer().domElement.style.touchAction = 'pan-y';

      const clear = () => {
        flight = null;
        jet.visible = false;
        for (const m of [...route.children]) {
          route.remove(m);
          m.geometry.dispose();
          m.material.dispose();
        }
      };

      const place = (t: number, back: boolean) => {
        if (!flight) return;
        const p = flight.at(t);
        const ahead = flight.at(Math.min(1, t + 0.004));
        const behind = flight.at(Math.max(0, t - 0.004));
        const forward = ahead.sub(behind).normalize();
        if (back) forward.negate();
        const right = new T.Vector3().crossVectors(p, forward).normalize();
        const up = new T.Vector3().crossVectors(forward, right).normalize();
        jet.position.copy(p);
        jet.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, up, forward));
        // Aparece al despegar y se recoge al llegar
        const grow = Math.min(1, Math.min(t, 1 - t) * 14 + 0.25);
        jet.scale.setScalar(flight.size * grow);
      };

      const update = (p: Omit<Props, 'label'>) => {
        clear();
        const spots = [p.from, p.to].filter(Boolean) as Spot[];
        const pair = spots.length === 2;
        const ang = pair ? vec(spots[0]).angleTo(vec(spots[1])) : 0;
        const flies = pair && ang > 0.002 && ang < Math.PI - 0.02;
        // En pantallas bajas (teléfono) se aleja para que la ruta quepa entre el título y los códigos
        const low = el.clientHeight < 560;
        const view = flies ? Math.min(low ? 3 : 2.3, Math.max(0.32, ang * (low ? 2.6 : 1.6))) : spots.length ? 1.25 : 2.1;
        const east = pair && ((spots[1].lng - spots[0].lng + 540) % 360) - 180 >= 0;
        globe.htmlElementsData(spots.map((s) => ({ ...s, side: (s === p.from) === (pair ? east : false) ? 'l' : 'r' })));
        globe.ringsData(spots.map((s) => ({ ...s, r: Math.max(0.7, view * 2.6) })));
        controls.autoRotate = !reduce && !spots.length;

        if (!spots.length) return globe.pointOfView({ lat: 14, lng: -58, altitude: view }, reduce ? 0 : 1200);
        if (!flies) return globe.pointOfView({ lat: spots[0].lat, lng: spots[0].lng, altitude: view }, reduce ? 0 : 1400);

        const a = vec(spots[0]).normalize();
        const b = vec(spots[1]).normalize();
        const lift = Math.min(0.3, ang * 0.2);
        const at = (t: number) => {
          const v = a.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).addScaledVector(b, Math.sin(t * ang) / Math.sin(ang));
          return v.normalize().multiplyScalar(R * (1.005 + lift * Math.sin(Math.PI * t)));
        };
        const curve = new T.CatmullRomCurve3(Array.from({ length: 65 }, (_, i) => at(i / 64)));
        const tube = (r: number, opacity: number) => {
          const m = new T.Mesh(new T.TubeGeometry(curve, SEG, r, SIDES), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity }));
          route.add(m);
          return m;
        };
        tube(view * 0.13, 0.3);
        const trail = tube(view * 0.24, 0.95);
        flight = { at, trail, size: view * 8, time: 4200 + ang * 2600, began: performance.now() + (reduce ? 0 : 900), both: p.roundTrip };
        jet.visible = true;
        if (reduce) place(0.5, false);
        else {
          trail.geometry.setDrawRange(0, 0);
          place(0, false);
        }

        // La cámara mira al centro de la ruta, algo al norte para que el arco no quede bajo el título
        const mid = globe.toGeoCoords(a.clone().add(b).normalize().multiplyScalar(R));
        globe.pointOfView({ lat: Math.min(75, mid.lat + view * (low ? 2 : 5)), lng: mid.lng, altitude: view }, reduce ? 0 : 1500);
      };

      const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (!flight || now < flight.began) return;
        const total = flight.time + 700; // pausa al llegar
        const n = Math.floor((now - flight.began) / total);
        const back = flight.both && n % 2 === 1;
        const k = ease(Math.min(1, ((now - flight.began) % total) / flight.time));
        const t = back ? 1 - k : k;
        place(t, back);
        const ring = SIDES * 6; // índices por tramo del tubo
        const cut = Math.floor(t * SEG) * ring;
        if (back) flight.trail.geometry.setDrawRange(cut, SEG * ring - cut);
        else flight.trail.geometry.setDrawRange(0, cut);
      };

      const fit = () => globe.width(el.clientWidth).height(el.clientHeight);
      fit();
      ro = new ResizeObserver(fit);
      ro.observe(el);
      api.current = { update };
      globe.pointOfView({ lat: 14, lng: -58, altitude: 2.1 }, 0);
      update(latest.current);

      // Fuera de pantalla no gasta batería
      io = new IntersectionObserver(([e]) => {
        cancelAnimationFrame(raf);
        if (e.isIntersecting) {
          globe.resumeAnimation();
          if (!reduce) raf = requestAnimationFrame(tick);
        } else globe.pauseAnimation();
      });
      io.observe(el);
      setState('ready');
    })().catch((e) => {
      // Sin WebGL la página sigue sirviendo: solo falta el mapa
      console.warn('Globo no disponible:', e);
      if (!disposed) setState('off');
    });

    return () => {
      disposed = true;
      api.current = null;
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      globe?.pauseAnimation?.();
      globe?._destructor?.();
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={box} role="img" aria-label={label} className={`absolute inset-0 cursor-grab transition-opacity duration-1000 active:cursor-grabbing ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
      {state !== 'ready' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="aspect-square h-[62%] max-w-[80%] rounded-full bg-[radial-gradient(circle_at_35%_30%,#1b2635,#0f1722_70%)]" />
        </div>
      )}
    </div>
  );
}
