/**
 * Closing sections shared by the Solutions designs: the four goals as tiles
 * that rise in a wave and flood with colour on hover, then a CTA with a
 * magnetic button.
 */
import { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { GOALS, ACCENT, EASE } from "./data";

export const WRAP = "w-full max-w-[1240px] mx-auto px-5 sm:px-8";

export function Goals({ dark = false }) {
  return (
    <section className={`py-28 ${dark ? "bg-[#0b1220] text-white" : "bg-white"}`}>
      <div className={WRAP}>
        <motion.div className="overflow-hidden" initial="hide" whileInView="show" viewport={{ once: true, amount: 0.8 }}>
          <motion.h2 variants={{ hide: { y: "105%" }, show: { y: 0 } }} transition={{ duration: 0.9, ease: EASE }} className={`text-[clamp(2rem,4vw,3.6rem)] font-semibold leading-[1.02] tracking-[-0.045em] ${dark ? "text-white" : "text-slate-900"}`}>
            Whatever you sell, the goals are the same.
          </motion.h2>
        </motion.div>
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {GOALS.map((g, i) => {
            const color = ACCENT[g.tone];
            return (
              <motion.div key={g.title} initial={{ opacity: 0, y: 80, rotateX: -35 }} whileInView={{ opacity: 1, y: 0, rotateX: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.9, delay: i * 0.1, ease: EASE }} style={{ transformPerspective: 900 }}>
                <Link to={g.link} className={`group relative flex flex-col h-full min-h-[300px] rounded-[28px] p-7 overflow-hidden border ${dark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50"}`}>
                  <span className="absolute left-1/2 top-full w-[220%] aspect-square -translate-x-1/2 rounded-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[60%]" style={{ background: color }} />
                  <span className="relative flex items-center justify-between">
                    <span className="w-12 h-12 rounded-2xl flex items-center justify-center transition-colors duration-500 group-hover:bg-white/20 group-hover:text-white" style={{ background: `${color}1f`, color }}>
                      <g.icon className="w-6 h-6" />
                    </span>
                    <ArrowUpRight className={`w-5 h-5 transition-all duration-500 group-hover:text-white group-hover:rotate-45 ${dark ? "text-white/40" : "text-slate-400"}`} />
                  </span>
                  <span className={`relative mt-auto block text-2xl font-semibold tracking-tight transition-colors duration-500 group-hover:text-white ${dark ? "text-white" : "text-slate-900"}`}>{g.title}</span>
                  <span className={`relative mt-2 block text-sm transition-colors duration-500 group-hover:text-white/90 ${dark ? "text-white/60" : "text-slate-600"}`}>{g.desc}</span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Magnetic({ children }) {
  const ref = useRef(null);
  const x = useSpring(useMotionValue(0), { stiffness: 200, damping: 15 });
  const y = useSpring(useMotionValue(0), { stiffness: 200, damping: 15 });
  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onPointerMove={(e) => {
        const r = ref.current.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * 0.35);
        y.set((e.clientY - r.top - r.height / 2) * 0.35);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className="inline-block"
    >
      {children}
    </motion.div>
  );
}

export function Cta() {
  return (
    <section className="relative py-32 bg-blue-600 text-white overflow-hidden">
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: "linear" }} className="absolute -right-40 -top-40 w-[600px] h-[600px] rounded-full border border-white/15" />
      <motion.div animate={{ rotate: -360 }} transition={{ duration: 80, repeat: Infinity, ease: "linear" }} className="absolute -left-56 -bottom-72 w-[700px] h-[700px] rounded-full border border-white/10" />
      <div className={`relative ${WRAP} text-center`}>
        <motion.div className="overflow-hidden" initial="hide" whileInView="show" viewport={{ once: true }}>
          <motion.h2 variants={{ hide: { y: "105%" }, show: { y: 0 } }} transition={{ duration: 1, ease: EASE }} className="text-[clamp(2.4rem,6vw,5.4rem)] font-semibold leading-[1] tracking-[-0.05em]">
            Your trade. Your bills.
          </motion.h2>
        </motion.div>
        <motion.div className="overflow-hidden" initial="hide" whileInView="show" viewport={{ once: true }}>
          <motion.h2 variants={{ hide: { y: "105%" }, show: { y: 0 } }} transition={{ duration: 1, delay: 0.1, ease: EASE }} className="text-[clamp(2.4rem,6vw,5.4rem)] font-semibold leading-[1] tracking-[-0.05em] text-blue-200">
            Sorted in minutes.
          </motion.h2>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.4 }} className="mt-12 flex flex-wrap items-center justify-center gap-4">
          <Magnetic>
            <Link to="/signin" className="group inline-flex items-center gap-2 h-14 px-8 rounded-full bg-white text-blue-700 font-semibold hover:bg-blue-50 transition-colors">
              Try the live demo <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </Magnetic>
          <Link to="/contact" className="inline-flex items-center h-14 px-8 rounded-full border border-white/40 font-semibold hover:bg-white/10 transition-colors">
            Talk to our team
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
