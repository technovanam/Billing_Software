/**
 * Final call to action on navy: big headline, a spinning circular badge and
 * a PAID stamp that lands when the panel scrolls into view.
 */
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { EASE, WRAP, NAVY, useSeen } from "./shared";

function SpinBadge() {
  const text = "LIVE DEMO • NO SIGN-UP • GST READY • ";
  return (
    <div className="relative w-36 h-36">
      <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full [animation:kd-spin_18s_linear_infinite]" aria-hidden="true">
        <defs>
          <path id="kd-badge-circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text className="fill-white text-[15px] font-semibold tracking-[0.2em]">
          <textPath href="#kd-badge-circle">{text}</textPath>
        </text>
      </svg>
      <span className="absolute inset-[30%] rounded-full bg-blue-600 flex items-center justify-center text-white">
        <ArrowRight className="w-6 h-6 -rotate-45" />
      </span>
    </div>
  );
}

export function FinalCta() {
  const [ref, seen] = useSeen(0.5);
  return (
    <section className="py-24 bg-white">
      <style>{"@keyframes kd-spin{to{transform:rotate(360deg)}}"}</style>
      <div className={WRAP}>
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 60, scale: 0.96 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.9, ease: EASE }}
          className="relative overflow-hidden rounded-[36px] px-7 sm:px-14 py-16 sm:py-20 text-white"
          style={{ backgroundColor: NAVY }}
        >
          <div className="absolute -right-24 -top-24 w-[420px] h-[420px] rounded-full bg-blue-600/40 blur-[110px]" />
          <div className="relative grid lg:grid-cols-[1fr_auto] gap-12 items-center">
            <div>
              <h2 className="text-[clamp(2.4rem,5.4vw,5rem)] font-semibold tracking-[-0.045em] leading-[1.02]">
                Your next invoice
                <br />
                could be{" "}
                <span className="relative inline-block">
                  <span className="text-blue-400">paid</span>
                  <motion.span
                    initial={{ scale: 3, opacity: 0, rotate: -30 }}
                    animate={seen ? { scale: 1, opacity: 1, rotate: -12 } : {}}
                    transition={{ type: "spring", stiffness: 320, damping: 15, delay: 0.6 }}
                    className="absolute -right-6 -top-6 sm:-right-14 sm:-top-8 px-2 py-0.5 border-[3px] border-emerald-400 text-emerald-400 rounded-md text-[0.28em] font-black tracking-widest"
                  >
                    PAID
                  </motion.span>
                </span>{" "}
                today.
              </h2>
              <p className="mt-6 max-w-xl text-slate-400 text-base sm:text-lg">Explore the live demo now, or ask for your own account and we will set it up with your business details.</p>
              <div className="mt-9 flex flex-col sm:flex-row gap-3">
                <Link
                  to="/signin"
                  className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-500 transition-colors"
                >
                  Try the live demo <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/signup" className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl border border-white/20 text-white font-medium hover:bg-white/10 transition-colors">
                  Request an account
                </Link>
              </div>
            </div>
            <Link to="/signup" aria-label="Request an account" className="justify-self-center max-lg:hidden">
              <SpinBadge />
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
