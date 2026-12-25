(function() {
	// src/scripts/util.ts
	const all = (s, root = document) => [...root.querySelectorAll(s)];
	const one = (s, root = document) => root.querySelector(s);
	const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
	const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
	/** Choices carried in the address, such as /donate/?amount=5000. The packed preview sets its own. */
	const query = () => new URLSearchParams(window.previewQuery ?? location.search);
	/** Shows messages beside their fields, links them for screen readers and moves focus to the first one. */
	function showErrors(form, errors) {
		all("[data-error]", form).forEach((p) => {
			const key = p.dataset.error;
			const field = one(`[name="${key}"]`, form);
			p.textContent = errors[key] ?? "";
			if (errors[key]) {
				field.setAttribute("aria-invalid", "true");
				field.setAttribute("aria-describedby", p.id);
			} else {
				field.removeAttribute("aria-invalid");
				field.removeAttribute("aria-describedby");
			}
		});
		const first = Object.keys(errors)[0];
		if (first) one(`[name="${first}"]`, form).focus();
		return !first;
	}
	// src/scripts/shell.ts
	/** Header and phone menu. Runs once per page load. */
	function initShell() {
		const head = one("[data-head]");
		const btn = one("[data-menu]");
		const wide = matchMedia("(min-width: 960px)");
		const setMenu = (open) => {
			btn.setAttribute("aria-expanded", String(open));
			one("[data-menu-label]", btn).textContent = open ? "Close" : "Menu";
			head.classList.toggle("open", open);
			document.documentElement.classList.toggle("menu-open", open);
		};
		btn.addEventListener("click", () => setMenu(btn.getAttribute("aria-expanded") !== "true"));
		head.addEventListener("click", (e) => {
			if (e.target.closest("a")) setMenu(false);
		});
		head.addEventListener("focusout", (e) => {
			if (e.relatedTarget && !head.contains(e.relatedTarget)) setMenu(false);
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && head.classList.contains("open")) {
				setMenu(false);
				btn.focus();
			}
		});
		wide.addEventListener("change", () => setMenu(false));
		const stick = () => head.classList.toggle("stuck", scrollY > 40);
		addEventListener("scroll", stick, { passive: true });
		stick();
	}
	// src/scripts/page.ts
	/** Runs `show` once, when the element comes into view. Only what is still below the screen waits. */
	function whenSeen(els, before, show) {
		if (calm() || !("IntersectionObserver" in window)) return;
		const io = new IntersectionObserver((entries) => entries.forEach((e) => {
			if (!e.isIntersecting) return;
			show(e.target);
			io.unobserve(e.target);
		}), { rootMargin: "0px 0px -8% 0px" });
		els.forEach((el) => {
			if (el.getBoundingClientRect().top > innerHeight * .92) {
				before(el);
				io.observe(el);
			}
		});
	}
	function countUp(el) {
		const to = Number(el.dataset.count);
		const start = performance.now();
		const tick = (now) => {
			const t = Math.min((now - start) / 1200, 1);
			el.textContent = Math.round(to * (1 - (1 - t) ** 4)) + (el.dataset.suffix ?? "");
			if (t < 1) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}
	/** Home hero: pointing at a service swaps the photo in the orange card. Nothing moves on its own. */
	function initHero(root) {
		const shots = all("[data-shot]", root);
		const show = (key) => shots.forEach((s) => s.classList.toggle("on", s.dataset.shot === key));
		all("[data-show]", root).forEach((a) => {
			const on = () => show(a.dataset.show);
			a.addEventListener("pointerenter", on);
			a.addEventListener("focus", on);
			a.addEventListener("pointerleave", () => show("studio"));
			a.addEventListener("blur", () => show("studio"));
		});
	}
	/** Project cards: a "View case" label follows the pointer over the image. Mouse and pen only. */
	function initCards() {
		if (calm() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
		all("[data-card] .wc-media").forEach((media) => {
			const label = one(".wc-cursor", media);
			let frame = 0;
			media.addEventListener("pointermove", (e) => {
				cancelAnimationFrame(frame);
				frame = requestAnimationFrame(() => {
					const r = media.getBoundingClientRect();
					label.style.translate = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
					const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
					media.style.setProperty("--rx", `${(-y * 3).toFixed(2)}deg`);
					media.style.setProperty("--ry", `${(x * 3).toFixed(2)}deg`);
				});
			});
			media.addEventListener("pointerleave", () => {
				media.style.removeProperty("--rx");
				media.style.removeProperty("--ry");
			});
		});
	}
	/** Chips that show or hide the items below them. Reads ?discipline= on first load. */
	function initFilter(root) {
		const items = all("[data-kinds]", root);
		const status = one("[data-filter-status]", root);
		const empty = root.querySelector("[data-filter-empty]");
		const radios = all(".chips input", root);
		const apply = (value, animate) => {
			let shown = 0;
			items.forEach((el) => {
				const on = !value || el.dataset.kinds.split(" ").includes(value);
				el.hidden = !on;
				if (!on) return;
				shown++;
				el.classList.remove("wait");
				if (animate && !calm()) el.animate([{
					opacity: 0,
					transform: "translateY(24px) scale(.98)"
				}, {
					opacity: 1,
					transform: "none"
				}], {
					duration: 520,
					delay: shown * 60,
					fill: "backwards",
					easing: "cubic-bezier(.2,.7,.15,1)"
				});
			});
			status.textContent = `${shown} shown`;
			if (empty) empty.hidden = shown > 0;
		};
		radios.forEach((r) => r.addEventListener("change", () => apply(r.value, true)));
		const asked = query().get(radios[0]?.name ?? "");
		const pick = radios.find((r) => r.value === asked);
		if (asked && pick) {
			pick.checked = true;
			apply(asked, false);
		}
	}
	/** Team page: filter by group. */
	function initTeamFilter(box) {
		const items = all("[data-group]");
		const status = one("[data-team-status]", box);
		all("input", box).forEach((r) => r.addEventListener("change", () => {
			let shown = 0;
			items.forEach((el) => {
				const on = !r.value || el.dataset.group === r.value;
				el.hidden = !on;
				if (on) {
					shown++;
					el.classList.remove("wait");
					if (!calm()) el.animate([{
						opacity: 0,
						transform: "translateY(20px)"
					}, {
						opacity: 1,
						transform: "none"
					}], {
						duration: 480,
						delay: shown * 50,
						fill: "backwards",
						easing: "cubic-bezier(.2,.7,.15,1)"
					});
				}
			});
			status.textContent = `${shown} shown`;
		}));
	}
	/** The three-step brief. It checks each step, then shows a demo confirmation. Nothing is sent or stored. */
	function initBrief(form) {
		const steps = all("[data-step]", form);
		const dots = all("[data-step-dot]", form);
		const status = one("[data-step-status]", form);
		const done = one("[data-done]");
		let at = 1;
		const service = query().get("service");
		if (service) all("[name=\"services\"]", form).forEach((c) => {
			if (c.value === service) c.checked = true;
		});
		const go = (n) => {
			at = n;
			steps.forEach((s) => s.hidden = Number(s.dataset.step) !== n);
			dots.forEach((d) => {
				const k = Number(d.dataset.stepDot);
				d.classList.toggle("past", k < n);
				k === n ? d.setAttribute("aria-current", "step") : d.removeAttribute("aria-current");
			});
			status.textContent = `Step ${n} of ${steps.length}`;
			const step = steps[n - 1];
			if (!calm()) step.animate([{
				opacity: 0,
				transform: "translateX(24px)"
			}, {
				opacity: 1,
				transform: "none"
			}], {
				duration: 420,
				easing: "cubic-bezier(.2,.7,.15,1)"
			});
			one("legend", step).setAttribute("tabindex", "-1");
			one("legend", step).focus({ preventScroll: true });
			form.scrollIntoView({
				behavior: calm() ? "instant" : "smooth",
				block: "start"
			});
		};
		const val = (name) => form.elements.namedItem(name)?.value.trim() ?? "";
		const check = (n) => {
			const e = {};
			const step = steps[n - 1];
			if (n === 1 && !all("[name=\"services\"]:checked", form).length) e.services = "Choose at least one service.";
			if (n === 2) {
				if (!val("company")) e.company = "Add an artist or project name. A made-up one is fine.";
				if (val("about").length < 10) e.about = "Tell us a little more, at least a short sentence.";
			}
			if (n === 3) {
				if (!val("name")) e.name = "Add your name. A made-up one is fine.";
				if (!emailOk(val("email"))) e.email = "Enter an email address like name@example.com.";
				if (!one("[name=\"ok\"]", form).checked) e.ok = "Tick the box to confirm this is a demo.";
			}
			if (e.services) {
				const p = one("[data-error=\"services\"]", step);
				p.textContent = e.services;
				one("[name=\"services\"]", form).focus();
				return false;
			}
			one("[data-error=\"services\"]", form).textContent = "";
			return showErrors(step, e);
		};
		all("[data-next]", form).forEach((b) => b.addEventListener("click", () => {
			if (check(at)) go(at + 1);
		}));
		all("[data-back]", form).forEach((b) => b.addEventListener("click", () => go(at - 1)));
		all("[name=\"services\"]", form).forEach((c) => c.addEventListener("change", () => {
			one("[data-error=\"services\"]", form).textContent = "";
		}));
		form.addEventListener("submit", (e) => {
			e.preventDefault();
			if (!check(3)) return;
			const rows = [
				["Services", all("[name=\"services\"]:checked", form).map((c) => one("b", c.parentElement).textContent).join(", ")],
				["Artist or project", val("company")],
				["Budget", form.querySelector("[name=\"budget\"]:checked")?.value ?? ""],
				["When", val("when")]
			];
			one("[data-done-sum]").replaceChildren(...rows.map(([k, v]) => {
				const d = document.createElement("div");
				d.append(Object.assign(document.createElement("dt"), { textContent: k }), Object.assign(document.createElement("dd"), { textContent: v }));
				return d;
			}));
			form.reset();
			form.hidden = true;
			done.hidden = false;
			done.focus();
			done.scrollIntoView({
				behavior: calm() ? "instant" : "smooth",
				block: "start"
			});
		});
		one("[data-again]", done).addEventListener("click", () => {
			done.hidden = true;
			form.hidden = false;
			go(1);
		});
	}
	/** Everything that belongs to the page in #main. Runs again when the preview swaps pages. */
	function initPage() {
		const main = one("main");
		whenSeen(all("[data-reveal]", main), (el) => el.classList.add("wait"), (el) => el.classList.remove("wait"));
		whenSeen(all("[data-count]", main), (el) => {
			el.textContent = "0" + (el.dataset.suffix ?? "");
		}, countUp);
		const hero = main.querySelector("[data-hero]");
		if (hero) initHero(hero);
		initCards();
		all("[data-filter]", main).forEach(initFilter);
		const tf = main.querySelector("[data-team-filter]");
		if (tf) initTeamFilter(tf);
		const brief = main.querySelector("[data-brief]");
		if (brief) initBrief(brief);
	}
	// src/data/site.ts
	/** Placeholder details. Replace before any real use. */
	const contact = {
		email: "hello@studio40.example",
		phone: "+234 000 000 0000",
		address: "Placeholder studio address, Yaba, Lagos",
		hours: "Monday to Saturday, 10:00 to 22:00 WAT (placeholder)"
	};
	const disciplines = [
		{
			id: "recording",
			n: "01",
			name: "Recording",
			line: "Vocals, bands and live rooms, captured with care.",
			text: "Tracking for vocalists, bands, choirs and percussion ensembles in a treated live room, a vocal booth and a control room, with an engineer on every session.",
			deliverables: [
				"Engineer-led tracking sessions",
				"Vocal production and comping",
				"Live band and ensemble recording",
				"Session musicians on request",
				"Stems and session files"
			],
			photo: "mic-dreads",
			alt: "A singer with locs performs into a handheld microphone under a spotlight"
		},
		{
			id: "production",
			n: "02",
			name: "Production",
			line: "From a voice note to a finished record.",
			text: "Producers who build beats, arrangements and full records with you, from Afrobeats and Afro-pop to highlife, gospel, jazz and alté.",
			deliverables: [
				"Beat making and arrangement",
				"Songwriting camps",
				"Pre-production and demos",
				"Live instrument overdubs",
				"Reference mixes"
			],
			photo: "phones-glasses",
			alt: "A producer in glasses and headphones concentrates on a track"
		},
		{
			id: "mixing",
			n: "03",
			name: "Mix & Master",
			line: "Loud where it counts, clear everywhere.",
			text: "Mixing and mastering for streaming, radio, clubs and vinyl, with revisions, alternate versions and loudness checked for every platform.",
			deliverables: [
				"Stereo mixing",
				"Mastering for streaming and radio",
				"Instrumental and clean versions",
				"Stem mastering",
				"Dolby Atmos mixes (sample service)"
			],
			photo: "gear-console",
			alt: "A large analogue mixing console glowing with orange and green lights"
		},
		{
			id: "sound",
			n: "04",
			name: "Sound for Picture",
			line: "Music and sound for films, ads and podcasts.",
			text: "Original scores, sonic logos, voice-over recording and final audio mixes for films, commercials, live session videos and podcasts.",
			deliverables: [
				"Sonic branding and jingles",
				"Scores and music to picture",
				"Voice-over recording",
				"Podcast production",
				"Live session videos"
			],
			photo: "film-kneel",
			alt: "A camera operator kneels on a pavement to line up a low shot"
		}
	];
	const budgets = [
		"Under ₦250k (sample range)",
		"₦250k to ₦1m (sample range)",
		"₦1m to ₦5m (sample range)",
		"Over ₦5m (sample range)",
		"Not sure yet"
	];
	// src/scripts/assistant.ts
	const START = [
		"What does Studio/40 do?",
		"Can I book by the hour?",
		"Show me some recording work",
		"Is Studio/40 real?"
	];
	/** Words that point at each service. */
	const SERVICE = {
		recording: /\b(record(ing)?|track(ing)?|vocals?|booth|sing(er|ing)?|band|choir|live room)\b/,
		production: /\b(produc(e|er|tion|ing)|beats?|instrumental|arrang\w*|songwrit\w*|afrobeats?|amapiano|gospel|demo)\b/,
		mixing: /\b(mix(ing|es)?|master(ing|ed)?|loud(ness)?|atmos|stems?)\b/,
		sound: /\b(sound for picture|film|video|ads?|adverts?|commercials?|jingles?|sonic|podcasts?|voice.?overs?|score|sync)\b/
	};
	const has = (q, re) => re.test(q);
	const list = (xs) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
	const clean = (s) => ` ${s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9&,.%?/\s-]/g, " ").replace(/\s+/g, " ")} `;
	const name = (id) => disciplines.find((d) => d.id === id)?.name ?? id;
	function answer(raw, f, memory) {
		const q = clean(raw);
		const words = q.trim().split(" ").length;
		const reply = (text, more = {}) => ({
			text,
			next: START,
			...more,
			memory: {
				...memory,
				...more.memory
			}
		});
		const named = f.work.find((w) => q.includes(` ${w.title.toLowerCase().replace(/,/g, "")}`) || q.includes(` ${w.client.toLowerCase()}`) || q.includes(` ${w.client.toLowerCase().split(" ")[0]} `));
		const it = f.work.find((w) => w.id === memory.work);
		const service = Object.keys(SERVICE).find((k) => SERVICE[k].test(q));
		const person = f.team.find((p) => q.includes(` ${p.name.toLowerCase().split(" ")[0]} `) || q.includes(p.name.toLowerCase()));
		if (has(q, /^ (hi|hello|hey|good (morning|afternoon|evening)|greetings|wetin dey)\b/) && words < 5) return reply("Hello. I can explain our services and rooms, walk you through the sample projects, introduce the placeholder team or help you book a session.");
		if (has(q, /\b(thanks?|thank you|cheers|great|perfect|ok(ay)?|cool|nice)\b/) && words < 5) return reply("You are welcome. Ask me anything else about the studio.");
		if (has(q, /\b(are you (an? )?(ai|bot|robot|human|real person|chatgpt|claude)|what are you|who are you)\b/)) return reply("I am a scripted demo assistant. I answer from the sample content on this site, and nothing you type leaves your browser. A live site could connect a real AI service here, with its own privacy notice.", { next: ["What can you help with?", "Is Studio/40 real?"] });
		if (has(q, /\b(real|legit|genuine|registered|scam|fake|fictional|demo|exist|actual clients?)\b/)) return reply("No. Studio/40 is a fictional recording studio in a demo concept by Em & A Studios. Its artists, clients, projects, results, team members and journal entries are all placeholders, and none of them exist.", {
			links: [{ key: "about" }],
			next: ["What does Studio/40 do?", "Who made this site?"]
		});
		if (has(q, /\b(who (made|built|designed) (this|the) (site|website)|em (and|&)? ?a|template)\b/)) return reply("This site is a demo concept by Em & A Studios. It shows how a recording studio website could look and work, with sample content throughout.");
		if (has(q, /\b(results?|roi|awards?|clients? list|revenue|numbers|stats|statistics|how big|how many (people|staff|clients))\b/) && !named) return reply("Every number on this site is a placeholder. The project pages show sample outcomes to illustrate the layout, and they are clearly marked as not real results.", {
			links: [{ key: "work" }],
			next: ["Show me some recording work", "Is Studio/40 real?"]
		});
		if (has(q, /\b(what can you|help with|what do you know|options|menu)\b/)) return reply("I can describe the four services and the three rooms, summarise each sample project, introduce the placeholder team, point you to journal entries and explain how booking works.");
		if (has(q, /\b(cost|price|pricing|budget|how much|rates?|fees?|naira|quote)\b/)) return reply(`There are no real prices, because Studio/40 is fictional. The booking form uses sample budget ranges: ${list(budgets.slice(0, 4).map((b) => b.replace(" (sample range)", "")))}.`, {
			links: [{ key: "brief" }, { key: "models" }],
			next: ["How long does a project take?", "How do I book a session?"]
		});
		if (has(q, /\b(by the hour|hourly|lockout|day rate|per hour)\b/)) return reply("Yes, in this sample model. You can book hourly sessions (from three hours), a full-day lockout or a whole project. Every rate and length on the site is a placeholder.", {
			links: [{ key: "models" }, { key: "brief" }],
			next: ["How much does a session cost?", "What should I bring?"]
		});
		if (has(q, /\b(book(ing)?|session|reserve|availability|available|slot|start a project|work with you|enquir\w*|get started)\b/) && !has(q, /\b(bring|prepare)\b/)) return reply("The Book a session page has three short steps: what you need, the project and how to reach you. It is a demo, so it shows a confirmation and sends nothing. Please do not enter real details.", {
			links: [{ key: "brief" }],
			memory: { topic: "brief" },
			next: ["Can I book by the hour?", "What should I bring?"]
		});
		if (has(q, /\b(bring|prepare|first session|first time|nervous)\b/)) return reply("Bring your lyrics, two or three reference songs, any beats or stems you have, and water. Know your key and tempo if you can. The journal has a short checklist.", {
			links: [{ key: "journal:first-session" }, { key: "brief" }],
			next: ["Can I book by the hour?", "What are the rooms like?"]
		});
		if (has(q, /\b(rooms?|gear|equipment|console|microphones?|mics?|studio like|facilities|piano|booth)\b/)) return reply("There are three placeholder rooms: Room A, a live room for bands and ensembles; Room B, the control room with a large console; and a vocal booth for vocals, voice-over and podcasts. Equipment lists are samples.", {
			links: [{ key: "rooms" }],
			next: ["Can I book by the hour?", "Show me some recording work"]
		});
		if (has(q, /\b(how long|timeline|timescale|weeks|turnaround|deadline|process|how do you work|steps)\b/)) return reply("The sample process has five steps: listen, prepare, record, mix and release. In this sample model a single can take a few weeks, and an EP or album four to twelve weeks.", {
			links: [{ key: "process" }, { key: "models" }],
			next: ["How much does a session cost?", "How do I book a session?"]
		});
		if (person) return reply(`${person.name} is the placeholder ${person.role} in the ${person.group.toLowerCase()} group. The name and bio are invented, and the photo shows a stock model.`, {
			links: [{ key: `team:${person.id}` }, { key: "team" }],
			next: ["Who else is on the team?", "What is the culture like?"]
		});
		if (has(q, /\b(team|who works|staff|people|founder|ceo|engineers?|producers?|crew|who runs|leadership)\b/)) return reply(`The placeholder team has ${f.team.length} people, led by ${f.team[0].name} (${f.team[0].role}). It includes ${list(f.team.slice(1, 5).map((p) => `${p.name.split(" ")[0]} (${p.role.toLowerCase()})`))} and more.`, {
			links: [{ key: "team" }],
			next: ["Tell me about Dayo", "What is the culture like?"]
		});
		if (has(q, /\b(jobs?|hiring|careers?|vacanc\w*|internships?|apply|join)\b/)) return reply("Studio/40 is fictional and has no vacancies or internships. The Team page shows how an open applications note could look.", {
			links: [{ key: "join" }],
			next: ["Who is on the team?", "What is the culture like?"]
		});
		if (has(q, /\b(culture|values|beliefs|rituals|friday|listening|what is it like)\b/)) return reply("The sample culture is built on four house rules: loud never noisy, made in Lagos, artist first and credit the crew. Rituals include Friday listening, a monthly open mic and a shared Wednesday lunch.", {
			links: [{ key: "about" }, { key: "crit" }],
			next: ["Who is on the team?", "Why is it called Studio/40?"]
		});
		if (has(q, /\b(why (forty|40)|name|called|studio ?\/?40 mean)\b/)) return reply("In the sample story, forty is the number of seconds a listener gives a new song before deciding whether to skip. Every record has to earn its forty.", { links: [{ key: "about" }] });
		const w = named ?? (has(q, /\b(it|this|that|this project|that one)\b/) ? it : void 0);
		if (w && has(q, /\b(deliverables?|what did you (make|do|deliver)|outputs?|made)\b/)) return reply(`For ${w.title}, the sample deliverables were ${list(w.deliverables.map((x) => x.charAt(0).toLowerCase() + x.slice(1)))}.`, {
			links: [{ key: `work:${w.id}` }],
			memory: { work: w.id },
			next: [`What was the result for ${w.title}?`, "Show me other work"]
		});
		if (w && has(q, /\b(result|outcome|impact|work(ed)?|success)\b/)) return reply(`${w.title} has sample outcomes only, invented to show the layout. The case study marks them clearly as illustrative.`, {
			links: [{ key: `work:${w.id}` }],
			memory: { work: w.id },
			next: ["Show me other work", "How do I book a session?"]
		});
		if (w) {
			const nxt = f.work[(f.work.indexOf(w) + 1) % f.work.length];
			return reply(`${w.title} for ${w.client} (fictional): ${w.summary} Disciplines: ${list(w.disciplines.map(name).map((x) => x.toLowerCase()))}.`, {
				links: [{ key: `work:${w.id}` }],
				memory: { work: w.id },
				next: [
					`What did you make for ${w.title}?`,
					`Tell me about ${nxt.title}`,
					"How do I book a session?"
				]
			});
		}
		if (service) {
			const pool = f.work.filter((x) => x.disciplines.includes(service));
			const d = disciplines.find((x) => x.id === service);
			return reply(`${d.name}: ${d.text} Sample work: ${list(pool.map((x) => `${x.title} for ${x.client}`))}.`, {
				links: [{ key: `svc:${service}` }, { key: `filter:${service}` }],
				next: pool.slice(0, 2).map((x) => `Tell me about ${x.title}`).concat("How do I book a session?")
			});
		}
		if (has(q, /\b(work|portfolio|case stud\w*|projects?|examples?|show me|artists?|records?|songs?)\b/)) return reply(`There are ${f.work.length} sample projects, all for fictional artists and clients: ${list(f.work.map((x) => x.title))}.`, {
			links: [{ key: "work" }],
			next: [
				"Show me some recording work",
				"Tell me about Mainland Anthem",
				"Show me sound for picture"
			]
		});
		if (has(q, /\b(what (does|do) (studio|you) (40 )?do|services?|what is studio|about (the )?studio|overview)\b/)) return reply("Studio/40 is a fictional recording studio in Lagos with four services: recording, production, mix and master, and sound for picture. It has three placeholder rooms and one team across all four.", {
			links: [{ key: "services" }, { key: "work" }],
			next: [
				"What are the rooms like?",
				"How do you work?",
				"Who is on the team?"
			]
		});
		if (has(q, /\b(journal|blog|articles?|news|writing|insights?)\b/)) return reply(`The Journal has ${f.journal.length} sample entries. A good start is “${f.journal[0].title}”.`, {
			links: [{ key: `journal:${f.journal[0].id}` }, { key: "journal" }],
			next: ["What is the culture like?", "How do I book a session?"]
		});
		if (has(q, /\b(where|location|address|office|studio address|lagos|visit)\b/)) return reply(`The studio address is a placeholder in Yaba, Lagos. There is no real studio to visit. Placeholder email: ${contact.email}.`, {
			links: [{ key: "contact" }],
			next: ["How do I book a session?", "Is Studio/40 real?"]
		});
		if (has(q, /\b(contact|email|phone|call|reach you|speak to|talk to|whatsapp)\b/)) return reply(`The contact details are placeholders: ${contact.email} and ${contact.phone}. The quickest demo route is the booking form, which sends nothing.`, {
			links: [{ key: "brief" }, { key: "contact" }],
			next: ["How do I book a session?", "Is Studio/40 real?"]
		});
		return reply("I am not sure about that one. I can answer questions about our services, rooms, sample projects, the team, the process and booking a session.", { links: [{ key: "services" }, { key: "brief" }] });
	}
	// src/scripts/chat.ts
	const KEY = "studio40-demo-chat";
	const fresh = () => ({
		open: false,
		next: START,
		memory: {},
		lines: [{ text: "Hello. I can tell you about our services, the sample case studies, the rooms, the placeholder team and how to book a session. What would you like to know?" }]
	});
	/** Chat panel, on every page. The conversation is kept in this browser tab only. */
	function initChat() {
		const root = one("[data-chat]");
		const get = (name) => one(`[data-chat-${name}]`, root);
		const panel = get("panel");
		const opener = get("open");
		const log = get("log");
		const quick = get("quick");
		const form = get("form");
		const input = one("input", form);
		const parts = get("parts").content;
		const facts = JSON.parse(root.dataset.facts);
		let wait = 0;
		let state = fresh();
		try {
			state = {
				...state,
				...JSON.parse(sessionStorage.getItem(KEY) || "{}")
			};
		} catch {}
		const save = () => {
			try {
				sessionStorage.setItem(KEY, JSON.stringify({
					...state,
					lines: state.lines.slice(-30)
				}));
			} catch {}
		};
		const end = () => {
			log.scrollTop = log.scrollHeight;
		};
		const leave = (a) => {
			a.addEventListener("click", () => {
				if (innerWidth < 900 || /book/.test(a.getAttribute("href"))) toggle(false, false);
			});
			return a;
		};
		const link = ({ key, label }) => {
			const a = parts.querySelector(`[data-link="${key}"]`)?.cloneNode(true);
			if (a && label) a.textContent = label;
			return a && leave(a);
		};
		const draw = (line) => {
			const div = Object.assign(document.createElement("div"), { className: line.me ? "msg me" : "msg" });
			const p = document.createElement("p");
			p.append(Object.assign(document.createElement("span"), {
				className: "sr",
				textContent: line.me ? "You: " : "Assistant: "
			}), line.text);
			div.append(p);
			if (line.links?.length) {
				const row = Object.assign(document.createElement("div"), { className: "msg-links" });
				row.append(...line.links.map(link).filter((a) => !!a));
				div.append(row);
			}
			log.append(div);
			return div;
		};
		const drawQuick = () => quick.replaceChildren(...state.next.slice(0, 4).map((text) => {
			const b = Object.assign(document.createElement("button"), {
				type: "button",
				textContent: text
			});
			b.addEventListener("click", () => {
				ask(text);
				(matchMedia("(pointer: coarse)").matches ? log : input).focus({ preventScroll: true });
			});
			return b;
		}));
		function toggle(open, focus = true) {
			state.open = open;
			panel.hidden = !open;
			root.classList.toggle("is-open", open);
			opener.setAttribute("aria-expanded", String(open));
			if (open) end();
			if (focus) (open ? input : opener).focus({ preventScroll: true });
			save();
		}
		function ask(text) {
			if (wait) return;
			const here = facts.work.find((w) => w.title === document.querySelector("main h1 .sr")?.textContent?.trim())?.id;
			const fresh = here && here !== state.memory.page;
			const { next, memory: m, ...line } = answer(text, facts, {
				...state.memory,
				work: fresh ? here : state.memory.work ?? here
			});
			const memory = {
				...m,
				page: here
			};
			draw({
				me: true,
				text
			});
			state = {
				...state,
				next,
				memory,
				lines: [
					...state.lines,
					{
						me: true,
						text
					},
					line
				]
			};
			save();
			log.classList.add("typing");
			end();
			wait = setTimeout(() => {
				wait = 0;
				log.classList.remove("typing");
				const div = draw(line);
				drawQuick();
				log.scrollTop = Math.min(log.scrollHeight, div.offsetTop - log.offsetTop - 64);
			}, calm() ? 0 : 450);
		}
		opener.addEventListener("click", () => toggle(true));
		get("close").addEventListener("click", () => toggle(false));
		get("reset").addEventListener("click", () => {
			clearTimeout(wait);
			wait = 0;
			state = {
				...fresh(),
				open: true
			};
			log.classList.remove("typing");
			log.replaceChildren();
			state.lines.forEach(draw);
			drawQuick();
			save();
			input.focus({ preventScroll: true });
		});
		document.addEventListener("keydown", (e) => {
			if (e.key !== "Escape" || !state.open || !(panel.contains(document.activeElement) || document.activeElement === document.body)) return;
			e.stopPropagation();
			toggle(false);
		}, true);
		form.addEventListener("submit", (e) => {
			e.preventDefault();
			const text = input.value.trim();
			if (!text || wait) return;
			input.value = "";
			ask(text);
		});
		state.lines.forEach(draw);
		drawQuick();
		if (state.open && innerWidth >= 900) toggle(true, false);
	}
	// ../studio40-out/tmp/live.ts
	initShell();
	initPage();
	initChat();
})();
