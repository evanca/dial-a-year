---
inclusion: always
---

# Technical quality bar

Dial a Year targets top-tier, state-of-the-art technical implementation. Every change must meet the bar below in the areas it touches. When a trade-off is unavoidable, name it in the PR.

## Impressive is not enough

Beautiful animations, custom shaders and an ambitious interface make an app impressive. State of the art also means it:

- performs well on a five-year-old laptop;
- degrades gracefully on weaker phones;
- survives repeated rapid interactions;
- handles unreliable APIs;
- stays easy for another engineer to extend.

Choose the simplest technology that delivers the required experience. WebGPU, an elaborate framework, dozens of abstractions or a massive codebase are not goals. Add one only when a measured need demands it, and say why in the PR.

## The 10 signs

| Area | Signs of exceptional implementation |
|---|---|
| 1. Visual sophistication | Custom shaders, refined lighting, convincing depth, beautiful materials, cohesive visual language, and thoughtful post-processing |
| 2. Animation engineering | Fluid transitions, precise timing, coordinated movement, interruptible animations, and no visual jumps when users interact quickly |
| 3. GPU optimization | Efficient draw calls, instancing, optimized textures, adaptive pixel ratios, limited overdraw, and proper GPU resource management |
| 4. Performance | Consistent frame pacing, fast initial rendering, responsive interactions, minimal stutter, and good performance on mobile |
| 5. Interaction design | Natural pointer and touch interactions, smooth camera movements, responsive 3D objects, and intuitive spatial navigation |
| 6. API integration | Several APIs working together reliably, with caching, request cancellation, validation, rate-limit handling, and graceful failure states |
| 7. Architecture | Well-defined separation between rendering, animations, UI, application state, and API services, without unnecessary abstraction |
| 8. Responsive design | Thoughtfully adapted layouts, camera framing, interactions, and visual effects across different screens and device capabilities |
| 9. Reliability and accessibility | No broken states, no memory growth during prolonged use, recovery from rendering errors, keyboard support, and reduced-motion options |
| 10. Production quality | Automated tests, performance profiling, structured errors, useful monitoring, reproducible builds, and clean deployment |
