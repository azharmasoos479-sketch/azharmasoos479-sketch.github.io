(function(){
  var cfg = window.PORTFOLIO || {};
  var gh = "https://github.com/" + (cfg.GITHUB_USER || "");
  document.querySelectorAll("[data-github]").forEach(function(a){ a.href = gh; a.target = "_blank"; a.rel = "noopener"; });
  document.querySelectorAll(".gh-handle").forEach(function(s){ s.textContent = cfg.GITHUB_USER || ""; });
  document.querySelectorAll("[data-email]").forEach(function(a){ a.href = "mailto:" + (cfg.CONTACT_EMAIL || ""); });
  document.querySelectorAll(".email-text").forEach(function(s){ s.textContent = cfg.CONTACT_EMAIL || ""; });
  var y = document.getElementById("yr"); if (y) y.textContent = new Date().getFullYear();

  var btn = document.getElementById("menuBtn"), nav = document.getElementById("navLinks");
  if (btn) btn.addEventListener("click", function(){ var o = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", o); });
  nav.querySelectorAll("a").forEach(function(a){ a.addEventListener("click", function(){ nav.classList.remove("open"); btn.setAttribute("aria-expanded", false); }); });

  var fs = document.querySelectorAll(".f"), cards = document.querySelectorAll("#grid .card");
  fs.forEach(function(b){ b.addEventListener("click", function(){
    fs.forEach(function(x){ x.classList.toggle("on", x === b); });
    var f = b.dataset.f;
    cards.forEach(function(c){ c.classList.toggle("hide", f !== "all" && c.dataset.c.split(" ").indexOf(f) < 0); });
  }); });

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches){
    var els = document.querySelectorAll(".skill,.card,.step,.facts,.clink");
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target);} }); }, {rootMargin:"0px 0px -40px 0px"});
    els.forEach(function(el){ el.classList.add("reveal"); io.observe(el); });
  }
})();
