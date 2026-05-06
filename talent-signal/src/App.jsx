import { useState, useEffect } from "react";

const SAMPLE_CANDIDATES = [
  { id: 1, name: "Sarah Mitchell", role: "Senior Marketing Manager", company: "Unilever", startDate: "2021-03-15", jobType: "Marketing" },
  { id: 2, name: "James Okafor", role: "Software Engineer", company: "HSBC", startDate: "2022-11-01", jobType: "Technology" },
  { id: 3, name: "Priya Sharma", role: "Finance Analyst", company: "PwC", startDate: "2020-06-20", jobType: "Finance" },
  { id: 4, name: "Tom Brennan", role: "Operations Director", company: "Amazon", startDate: "2021-08-10", jobType: "Operations" },
  { id: 5, name: "Leila Hassan", role: "HR Business Partner", company: "Deloitte", startDate: "2023-01-05", jobType: "HR" },
  { id: 6, name: "Marcus Chen", role: "Product Manager", company: "Barclays", startDate: "2019-04-22", jobType: "Technology" },
];

function getYearsInRole(startDate) {
  const start = new Date(startDate);
  const now = new Date();
  const diff = (now - start) / (1000 * 60 * 60 * 24 * 365.25);
  return diff;
}

function YearsBadge({ years }) {
  const y = years.toFixed(1);
  if (years >= 3) return <span style={{ background: "#ff4e4e22", color: "#ff6b6b", border: "1px solid #ff4e4e55", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>🔥 {y} yrs — Ready</span>;
  if (years >= 2) return <span style={{ background: "#f59e0b22", color: "#fbbf24", border: "1px solid #f59e0b55", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>⏳ {y} yrs — Watch</span>;
  return <span style={{ background: "#10b98122", color: "#34d399", border: "1px solid #10b98155", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>✓ {y} yrs — Settled</span>;
}

export default function RecruitmentIntel() {
  const [candidates, setCandidates] = useState(() => {
    try {
      const saved = localStorage.getItem("talent_signal_candidates");
      return saved ? JSON.parse(saved) : SAMPLE_CANDIDATES;
    } catch { return SAMPLE_CANDIDATES; }
  });
  const [activeTab, setActiveTab] = useState("candidates");

  useEffect(() => {
    try { localStorage.setItem("talent_signal_candidates", JSON.stringify(candidates)); } catch {}
  }, [candidates]);
  const [jobTypeFilter, setJobTypeFilter] = useState("All");
  const [newsJobType, setNewsJobType] = useState("Technology");
  const [newsResults, setNewsResults] = useState(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [aiInsight, setAiInsight] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [newCand, setNewCand] = useState({ name: "", role: "", company: "", startDate: "", jobType: "Technology" });
  const [showAdd, setShowAdd] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [exportLoading, setExportLoading] = useState(false);
  const [exportMessages, setExportMessages] = useState(null);
  const [exportTab, setExportTab] = useState("csv");
  const [copyStates, setCopyStates] = useState({});

  function toggleSelect(id) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map(c => c.id)));
    }
  }

  function exportCSV(subset) {
    const rows = [
      ["First Name", "Last Name", "Current Role", "Company", "Sector", "Years in Role", "Readiness", "LinkedIn Search URL"]
    ];
    subset.forEach(c => {
      const years = getYearsInRole(c.startDate).toFixed(1);
      const readiness = years >= 3 ? "High" : years >= 2 ? "Medium" : "Low";
      const [first, ...rest] = c.name.split(" ");
      const last = rest.join(" ");
      const liUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(c.name + " " + c.company)}`;
      rows.push([first, last, c.role, c.company, c.jobType, years, readiness, liUrl]);
    });
    const csv = rows.map(r => r.map(v => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "linkedin_candidates.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  async function generateInMailBatch(subset) {
    setExportLoading(true);
    setExportMessages(null);
    try {
      const list = subset.map(c => ({
        name: c.name, role: c.role, company: c.company,
        sector: c.jobType, years: getYearsInRole(c.startDate).toFixed(1)
      }));
      const response = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1500,
          messages: [{
            role: "user",
            content: `You are an expert recruitment consultant. Generate a personalised LinkedIn InMail message for each candidate below. Each message must be under 300 characters (LinkedIn InMail limit), warm, specific to their role and tenure, and end with a soft call to action.

Candidates: ${JSON.stringify(list)}

Return ONLY a JSON array (no markdown, no preamble):
[
  {
    "name": "Full Name",
    "subject": "Short InMail subject line (max 200 chars)",
    "message": "InMail body under 300 chars",
    "linkedin_search": "https://www.linkedin.com/search/results/people/?keywords=Name+Company"
  }
]`
          }]
        })
      });
      const data = await response.json();
      const text = data.content.filter(b => b.type === "text").map(b => b.text).join("");
      const clean = text.replace(/```json|```/g, "").trim();
      setExportMessages(JSON.parse(clean));
    } catch (e) {
      setExportMessages([{ name: "Error", subject: "", message: "Could not generate messages. Please try again.", linkedin_search: "" }]);
    }
    setExportLoading(false);
  }

  function copyToClipboard(text, key) {
    navigator.clipboard.writeText(text).then(() => {
      setCopyStates(p => ({ ...p, [key]: true }));
      setTimeout(() => setCopyStates(p => ({ ...p, [key]: false })), 1500);
    });
  }

  const jobTypes = ["All", "Technology", "Finance", "Marketing", "Operations", "HR", "Sales", "Legal"];

  const filtered = candidates.filter(c =>
    jobTypeFilter === "All" || c.jobType === jobTypeFilter
  ).sort((a, b) => getYearsInRole(b.startDate) - getYearsInRole(a.startDate));

  const readyCount = candidates.filter(c => getYearsInRole(c.startDate) >= 3).length;
  const watchCount = candidates.filter(c => {
    const y = getYearsInRole(c.startDate);
    return y >= 2 && y < 3;
  }).length;

  async function fetchNewsIntel() {
    setNewsLoading(true);
    setNewsResults(null);
    try {
      const response = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          messages: [{
            role: "user",
            content: `You are a recruitment intelligence analyst. Search for the latest major business news (last 30 days) that could affect ${newsJobType} roles and candidates. Look for: layoffs, restructures, mergers/acquisitions, rapid growth/hiring surges, funding rounds, office closures, or major leadership changes at large companies.

Return ONLY a JSON array (no markdown, no preamble) of up to 5 news items in this exact format:
[
  {
    "company": "Company Name",
    "headline": "Short headline",
    "impact": "How this affects ${newsJobType} candidates — be specific (e.g. 50 roles at risk, 200 new hires planned)",
    "type": "layoff|growth|merger|restructure|funding",
    "urgency": "high|medium|low"
  }
]`
          }]
        })
      });
      const data = await response.json();
      const text = data.content.filter(b => b.type === "text").map(b => b.text).join("");
      const clean = text.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);
      setNewsResults(parsed);
    } catch (e) {
      setNewsResults([{ company: "Error", headline: "Could not fetch news", impact: "Please try again.", type: "restructure", urgency: "low" }]);
    }
    setNewsLoading(false);
  }

  async function getAiOutreach(candidate) {
    setSelectedCandidate(candidate);
    setAiInsight(null);
    setAiLoading(true);
    try {
      const years = getYearsInRole(candidate.startDate).toFixed(1);
      const response = await fetch("/api/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 600,
          messages: [{
            role: "user",
            content: `You are an expert recruitment consultant. A candidate has been in their role for ${years} years:

Name: ${candidate.name}
Role: ${candidate.role}
Company: ${candidate.company}
Sector: ${candidate.jobType}

Return ONLY JSON (no markdown, no preamble):
{
  "readiness": "High|Medium|Low",
  "reason": "One sentence why they are or aren't likely ready to move",
  "outreach": "A compelling 2-sentence personalised LinkedIn outreach message",
  "roles_to_pitch": ["Role 1", "Role 2", "Role 3"],
  "timing_tip": "Best time/approach to reach out"
}`
          }]
        })
      });
      const data = await response.json();
      const text = data.content.filter(b => b.type === "text").map(b => b.text).join("");
      const clean = text.replace(/```json|```/g, "").trim();
      setAiInsight(JSON.parse(clean));
    } catch (e) {
      setAiInsight({ readiness: "Error", reason: "Could not generate insight.", outreach: "", roles_to_pitch: [], timing_tip: "" });
    }
    setAiLoading(false);
  }

  function addCandidate() {
    if (!newCand.name || !newCand.role || !newCand.company || !newCand.startDate) return;
    setCandidates(prev => [...prev, { ...newCand, id: Date.now() }]);
    setNewCand({ name: "", role: "", company: "", startDate: "", jobType: "Technology" });
    setShowAdd(false);
  }

  const urgencyColor = { high: "#ff6b6b", medium: "#fbbf24", low: "#34d399" };
  const typeIcon = { layoff: "⚠️", growth: "🚀", merger: "🔗", restructure: "🔄", funding: "💰" };

  const inputStyle = {
    background: "#0d1117", border: "1px solid #30363d", borderRadius: 6,
    color: "#e6edf3", padding: "8px 12px", fontSize: 13, width: "100%", boxSizing: "border-box"
  };

  return (
    <div style={{ fontFamily: "'IBM Plex Mono', 'Courier New', monospace", background: "#090d13", minHeight: "100vh", color: "#e6edf3", padding: 24 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
        * { box-sizing: border-box; }
        button:hover { opacity: 0.85; cursor: pointer; }
        input:focus, select:focus { outline: 1px solid #388bfd; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-track { background: #090d13; } ::-webkit-scrollbar-thumb { background: #30363d; border-radius: 2px; }
        .card-hover:hover { border-color: #388bfd55 !important; background: #0d1117 !important; transition: all 0.15s; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes slideIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
      `}</style>

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#388bfd", boxShadow: "0 0 8px #388bfd" }} />
          <span style={{ fontSize: 11, color: "#8b949e", letterSpacing: 3, textTransform: "uppercase" }}>Recruitment Intelligence</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.5, fontFamily: "'IBM Plex Sans', sans-serif" }}>
          Talent <span style={{ color: "#388bfd" }}>Signal</span>
        </h1>
        <p style={{ margin: "4px 0 0", color: "#8b949e", fontSize: 13 }}>AI-powered candidate timing & market intelligence</p>
      </div>

      {/* Stats Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Total Tracked", value: candidates.length, color: "#e6edf3" },
          { label: "Ready to Move (3yr+)", value: readyCount, color: "#ff6b6b" },
          { label: "Watch List (2-3yr)", value: watchCount, color: "#fbbf24" },
        ].map(s => (
          <div key={s.label} style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: "14px 16px" }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: "#8b949e", marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid #21262d", paddingBottom: 0 }}>
        {[["candidates", "👤 Candidates"], ["news", "📡 Market Intel"], ["linkedin", "💼 LinkedIn Export"]].map(([key, label]) => (
          <button key={key} onClick={() => setActiveTab(key)} style={{
            background: "none", border: "none", color: activeTab === key ? "#388bfd" : "#8b949e",
            fontSize: 13, padding: "8px 16px", borderBottom: activeTab === key ? "2px solid #388bfd" : "2px solid transparent",
            fontFamily: "inherit", marginBottom: -1, fontWeight: activeTab === key ? 600 : 400
          }}>{label}</button>
        ))}
      </div>

      {/* CANDIDATES TAB */}
      {activeTab === "candidates" && (
        <div style={{ animation: "slideIn 0.2s ease" }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            <div style={{ flex: 1, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {jobTypes.map(jt => (
                <button key={jt} onClick={() => setJobTypeFilter(jt)} style={{
                  background: jobTypeFilter === jt ? "#388bfd" : "#0d1117",
                  border: `1px solid ${jobTypeFilter === jt ? "#388bfd" : "#21262d"}`,
                  color: jobTypeFilter === jt ? "#fff" : "#8b949e",
                  borderRadius: 20, padding: "4px 12px", fontSize: 12, fontFamily: "inherit"
                }}>{jt}</button>
              ))}
            </div>
            <button onClick={() => setShowAdd(v => !v)} style={{
              background: "#388bfd", border: "none", color: "#fff", borderRadius: 6,
              padding: "6px 14px", fontSize: 12, fontFamily: "inherit", fontWeight: 600
            }}>+ Add Candidate</button>
          </div>

          {showAdd && (
            <div style={{ background: "#0d1117", border: "1px solid #388bfd44", borderRadius: 8, padding: 16, marginBottom: 16, animation: "slideIn 0.15s ease" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                <input style={inputStyle} placeholder="Full name" value={newCand.name} onChange={e => setNewCand(p => ({ ...p, name: e.target.value }))} />
                <input style={inputStyle} placeholder="Job title" value={newCand.role} onChange={e => setNewCand(p => ({ ...p, role: e.target.value }))} />
                <input style={inputStyle} placeholder="Company" value={newCand.company} onChange={e => setNewCand(p => ({ ...p, company: e.target.value }))} />
                <input style={{ ...inputStyle, colorScheme: "dark" }} type="date" value={newCand.startDate} onChange={e => setNewCand(p => ({ ...p, startDate: e.target.value }))} />
                <select style={{ ...inputStyle }} value={newCand.jobType} onChange={e => setNewCand(p => ({ ...p, jobType: e.target.value }))}>
                  {jobTypes.filter(j => j !== "All").map(j => <option key={j}>{j}</option>)}
                </select>
              </div>
              <button onClick={addCandidate} style={{ background: "#388bfd", border: "none", color: "#fff", borderRadius: 6, padding: "7px 18px", fontSize: 12, fontFamily: "inherit", fontWeight: 600 }}>Add</button>
            </div>
          )}

          {filtered.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, padding: "6px 4px" }}>
              <input type="checkbox" checked={selectedIds.size === filtered.length && filtered.length > 0}
                onChange={toggleSelectAll} style={{ width: 14, height: 14, accentColor: "#388bfd", cursor: "pointer" }} />
              <span style={{ fontSize: 11, color: "#8b949e" }}>
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select all"}
              </span>
              {selectedIds.size > 0 && (
                <button onClick={() => { setActiveTab("linkedin"); setExportMessages(null); }} style={{
                  background: "#0d7377", border: "none", color: "#fff", borderRadius: 5,
                  padding: "3px 10px", fontSize: 11, fontFamily: "inherit", fontWeight: 600
                }}>Export {selectedIds.size} to LinkedIn →</button>
              )}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {filtered.map(c => {
              const years = getYearsInRole(c.startDate);
              return (
                <div key={c.id} className="card-hover" style={{
                  background: "#0a0e14", border: `1px solid ${selectedIds.has(c.id) ? "#388bfd55" : years >= 3 ? "#ff4e4e33" : "#21262d"}`,
                  borderRadius: 8, padding: "14px 16px", display: "flex", alignItems: "center", gap: 12
                }}>
                  <input type="checkbox" checked={selectedIds.has(c.id)} onChange={() => toggleSelect(c.id)}
                    style={{ width: 14, height: 14, accentColor: "#388bfd", flexShrink: 0, cursor: "pointer" }} />
                  <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#21262d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>
                    {c.name.charAt(0)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, fontFamily: "'IBM Plex Sans', sans-serif" }}>{c.name}</div>
                    <div style={{ color: "#8b949e", fontSize: 12, marginTop: 2 }}>{c.role} · <span style={{ color: "#58a6ff" }}>{c.company}</span></div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                    <YearsBadge years={years} />
                    <span style={{ fontSize: 10, color: "#8b949e" }}>{c.jobType}</span>
                  </div>
                  <button onClick={() => getAiOutreach(c)} style={{
                    background: "#161b22", border: "1px solid #30363d", color: "#8b949e",
                    borderRadius: 6, padding: "6px 12px", fontSize: 11, fontFamily: "inherit"
                  }}>AI Insight →</button>
                </div>
              );
            })}
          </div>

          {/* AI Insight Panel */}
          {selectedCandidate && (
            <div style={{ marginTop: 20, background: "#0d1117", border: "1px solid #388bfd44", borderRadius: 10, padding: 20, animation: "slideIn 0.2s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, fontFamily: "'IBM Plex Sans', sans-serif" }}>AI Insight — {selectedCandidate.name}</div>
                  <div style={{ fontSize: 11, color: "#8b949e" }}>{selectedCandidate.role} at {selectedCandidate.company}</div>
                </div>
                <button onClick={() => setSelectedCandidate(null)} style={{ background: "none", border: "none", color: "#8b949e", fontSize: 16, cursor: "pointer" }}>✕</button>
              </div>
              {aiLoading ? (
                <div style={{ color: "#388bfd", fontSize: 12, animation: "pulse 1.2s infinite" }}>● Generating insight...</div>
              ) : aiInsight ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "8px 12px", flex: 1 }}>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 4 }}>MOVE READINESS</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: aiInsight.readiness === "High" ? "#ff6b6b" : aiInsight.readiness === "Medium" ? "#fbbf24" : "#34d399" }}>{aiInsight.readiness}</div>
                    </div>
                    <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "8px 12px", flex: 3 }}>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 4 }}>REASON</div>
                      <div style={{ fontSize: 12 }}>{aiInsight.reason}</div>
                    </div>
                  </div>
                  <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "12px" }}>
                    <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 6 }}>💬 SUGGESTED OUTREACH</div>
                    <div style={{ fontSize: 12, color: "#cdd5e0", lineHeight: 1.6, fontStyle: "italic" }}>"{aiInsight.outreach}"</div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "10px 12px", flex: 2 }}>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 6 }}>ROLES TO PITCH</div>
                      {(aiInsight.roles_to_pitch || []).map(r => (
                        <div key={r} style={{ fontSize: 11, color: "#58a6ff", marginBottom: 3 }}>→ {r}</div>
                      ))}
                    </div>
                    <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "10px 12px", flex: 2 }}>
                      <div style={{ fontSize: 10, color: "#8b949e", marginBottom: 6 }}>⏱ TIMING TIP</div>
                      <div style={{ fontSize: 11 }}>{aiInsight.timing_tip}</div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* NEWS / MARKET INTEL TAB */}
      {activeTab === "news" && (
        <div style={{ animation: "slideIn 0.2s ease" }}>
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: 16, marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 8 }}>Search for business news affecting a specific job type:</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select value={newsJobType} onChange={e => setNewsJobType(e.target.value)} style={{ ...inputStyle, width: "auto", flex: 1 }}>
                {jobTypes.filter(j => j !== "All").map(j => <option key={j}>{j}</option>)}
              </select>
              <button onClick={fetchNewsIntel} disabled={newsLoading} style={{
                background: newsLoading ? "#21262d" : "#388bfd", border: "none", color: "#fff",
                borderRadius: 6, padding: "9px 18px", fontSize: 12, fontFamily: "inherit", fontWeight: 600, whiteSpace: "nowrap"
              }}>
                {newsLoading ? "Scanning..." : "🔍 Scan News"}
              </button>
            </div>
          </div>

          {newsLoading && (
            <div style={{ textAlign: "center", padding: 40, color: "#388bfd", fontSize: 13, animation: "pulse 1.2s infinite" }}>
              ● Scanning live business news for {newsJobType} market signals...
            </div>
          )}

          {newsResults && !newsLoading && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, animation: "slideIn 0.2s ease" }}>
              <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>
                {newsResults.length} signals found for <span style={{ color: "#388bfd" }}>{newsJobType}</span> roles
              </div>
              {newsResults.map((item, i) => (
                <div key={i} style={{
                  background: "#0a0e14", border: `1px solid ${urgencyColor[item.urgency] || "#21262d"}33`,
                  borderRadius: 8, padding: "14px 16px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                    <div>
                      <span style={{ fontSize: 14 }}>{typeIcon[item.type] || "📰"} </span>
                      <span style={{ fontWeight: 600, fontSize: 14, fontFamily: "'IBM Plex Sans', sans-serif" }}>{item.company}</span>
                      <span style={{ marginLeft: 8, background: "#21262d", borderRadius: 4, padding: "2px 6px", fontSize: 10, color: "#8b949e" }}>{item.type}</span>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: urgencyColor[item.urgency], textTransform: "uppercase", letterSpacing: 1 }}>
                      {item.urgency} priority
                    </span>
                  </div>
                  <div style={{ fontSize: 13, marginBottom: 6, color: "#cdd5e0" }}>{item.headline}</div>
                  <div style={{ background: "#161b22", borderRadius: 6, padding: "8px 10px" }}>
                    <span style={{ fontSize: 10, color: "#8b949e" }}>RECRUITMENT IMPACT: </span>
                    <span style={{ fontSize: 12, color: "#58a6ff" }}>{item.impact}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!newsResults && !newsLoading && (
            <div style={{ textAlign: "center", padding: 60, color: "#8b949e" }}>
              <div style={{ fontSize: 28, marginBottom: 12 }}>📡</div>
              <div style={{ fontSize: 13 }}>Select a job type and scan for live market signals</div>
            </div>
          )}
        </div>
      )}
      {/* LINKEDIN EXPORT TAB */}
      {activeTab === "linkedin" && (
        <div style={{ animation: "slideIn 0.2s ease" }}>
          {/* Sub-tabs */}
          <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
            {[["csv", "📥 CSV Export"], ["inmail", "✉️ InMail Generator"]].map(([k, l]) => (
              <button key={k} onClick={() => setExportTab(k)} style={{
                background: exportTab === k ? "#161b22" : "none",
                border: exportTab === k ? "1px solid #388bfd55" : "1px solid #21262d",
                color: exportTab === k ? "#e6edf3" : "#8b949e",
                borderRadius: 6, padding: "6px 14px", fontSize: 12, fontFamily: "inherit"
              }}>{l}</button>
            ))}
          </div>

          {/* Selection summary */}
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: 14, marginBottom: 16 }}>
            <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 10 }}>SELECTED CANDIDATES</div>
            {selectedIds.size === 0 ? (
              <div style={{ color: "#8b949e", fontSize: 12 }}>
                No candidates selected. Go to the <span style={{ color: "#388bfd", cursor: "pointer" }} onClick={() => setActiveTab("candidates")}>Candidates tab</span> and check the ones you want to export.
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {candidates.filter(c => selectedIds.has(c.id)).map(c => (
                  <div key={c.id} style={{ background: "#161b22", border: "1px solid #388bfd44", borderRadius: 20, padding: "3px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 6 }}>
                    <span>{c.name}</span>
                    <span style={{ color: "#8b949e" }}>·</span>
                    <span style={{ color: "#58a6ff" }}>{c.company}</span>
                    <span onClick={() => toggleSelect(c.id)} style={{ color: "#8b949e", cursor: "pointer", marginLeft: 2 }}>✕</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* CSV EXPORT */}
          {exportTab === "csv" && (
            <div>
              <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: 16, marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, fontFamily: "'IBM Plex Sans', sans-serif" }}>LinkedIn Sales Navigator — CSV Import</div>
                <div style={{ fontSize: 11, color: "#8b949e", lineHeight: 1.7, marginBottom: 12 }}>
                  Downloads a CSV with: Name, Company, Role, Sector, Years in Role, Readiness score, and a pre-built LinkedIn search URL for each candidate. Ready to import into Sales Navigator or your CRM.
                </div>
                <div style={{ background: "#090d13", borderRadius: 6, padding: 10, marginBottom: 12, fontFamily: "monospace", fontSize: 10, color: "#8b949e", overflowX: "auto", whiteSpace: "nowrap" }}>
                  "First Name","Last Name","Current Role","Company","Sector","Years in Role","Readiness","LinkedIn Search URL"
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => exportCSV(candidates.filter(c => selectedIds.has(c.id)))} disabled={selectedIds.size === 0} style={{
                    background: selectedIds.size === 0 ? "#21262d" : "#0d7377", border: "none", color: selectedIds.size === 0 ? "#8b949e" : "#fff",
                    borderRadius: 6, padding: "8px 16px", fontSize: 12, fontFamily: "inherit", fontWeight: 600
                  }}>⬇ Export Selected ({selectedIds.size})</button>
                  <button onClick={() => exportCSV(candidates.filter(c => getYearsInRole(c.startDate) >= 3))} style={{
                    background: "#ff4e4e22", border: "1px solid #ff4e4e55", color: "#ff6b6b",
                    borderRadius: 6, padding: "8px 16px", fontSize: 12, fontFamily: "inherit", fontWeight: 600
                  }}>🔥 Export All Ready (3yr+)</button>
                  <button onClick={() => exportCSV(candidates)} style={{
                    background: "#161b22", border: "1px solid #30363d", color: "#8b949e",
                    borderRadius: 6, padding: "8px 16px", fontSize: 12, fontFamily: "inherit"
                  }}>Export All</button>
                </div>
              </div>

              {/* Quick LinkedIn links */}
              <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 10 }}>QUICK LINKEDIN SEARCH LINKS</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {candidates.filter(c => selectedIds.has(c.id)).length === 0
                    ? candidates.slice(0, 4).map(c => (
                      <LinkedInRow key={c.id} c={c} copyToClipboard={copyToClipboard} copyStates={copyStates} />
                    ))
                    : candidates.filter(c => selectedIds.has(c.id)).map(c => (
                      <LinkedInRow key={c.id} c={c} copyToClipboard={copyToClipboard} copyStates={copyStates} />
                    ))
                  }
                </div>
              </div>
            </div>
          )}

          {/* INMAIL GENERATOR */}
          {exportTab === "inmail" && (
            <div>
              <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: 16, marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, fontFamily: "'IBM Plex Sans', sans-serif" }}>AI InMail Generator</div>
                <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 12 }}>
                  Generates personalised LinkedIn InMail subject lines and messages for each selected candidate. Each message is tailored to their tenure, role, and sector — under LinkedIn's 300-char limit.
                </div>
                <button onClick={() => generateInMailBatch(candidates.filter(c => selectedIds.has(c.id)))}
                  disabled={selectedIds.size === 0 || exportLoading} style={{
                    background: selectedIds.size === 0 || exportLoading ? "#21262d" : "#388bfd",
                    border: "none", color: selectedIds.size === 0 || exportLoading ? "#8b949e" : "#fff",
                    borderRadius: 6, padding: "8px 18px", fontSize: 12, fontFamily: "inherit", fontWeight: 600
                  }}>
                  {exportLoading ? "⏳ Generating..." : `✨ Generate InMails for ${selectedIds.size} candidate${selectedIds.size !== 1 ? "s" : ""}`}
                </button>
              </div>

              {exportLoading && (
                <div style={{ textAlign: "center", padding: 30, color: "#388bfd", fontSize: 12, animation: "pulse 1.2s infinite" }}>
                  ● Writing personalised InMail messages...
                </div>
              )}

              {exportMessages && !exportLoading && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, animation: "slideIn 0.2s ease" }}>
                  {exportMessages.map((m, i) => (
                    <div key={i} style={{ background: "#0a0e14", border: "1px solid #21262d", borderRadius: 8, padding: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13, fontFamily: "'IBM Plex Sans', sans-serif" }}>{m.name}</div>
                          <div style={{ fontSize: 10, color: "#8b949e", marginTop: 2 }}>Subject: <span style={{ color: "#cdd5e0" }}>{m.subject}</span></div>
                        </div>
                        <a href={m.linkedin_search} target="_blank" rel="noreferrer" style={{
                          background: "#0A66C2", color: "#fff", borderRadius: 5, padding: "4px 10px",
                          fontSize: 11, textDecoration: "none", fontWeight: 600
                        }}>Open LinkedIn ↗</a>
                      </div>
                      <div style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "10px 12px", marginBottom: 8 }}>
                        <div style={{ fontSize: 12, color: "#cdd5e0", lineHeight: 1.6 }}>{m.message}</div>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 10, color: m.message?.length > 300 ? "#ff6b6b" : "#34d399" }}>
                          {m.message?.length || 0}/300 chars
                        </span>
                        <button onClick={() => copyToClipboard(`Subject: ${m.subject}\n\n${m.message}`, `inmail-${i}`)} style={{
                          background: copyStates[`inmail-${i}`] ? "#10b98133" : "#161b22",
                          border: `1px solid ${copyStates[`inmail-${i}`] ? "#34d399" : "#30363d"}`,
                          color: copyStates[`inmail-${i}`] ? "#34d399" : "#8b949e",
                          borderRadius: 5, padding: "4px 12px", fontSize: 11, fontFamily: "inherit", cursor: "pointer"
                        }}>
                          {copyStates[`inmail-${i}`] ? "✓ Copied!" : "Copy"}
                        </button>
                      </div>
                    </div>
                  ))}
                  <button onClick={() => {
                    const all = exportMessages.map(m => `--- ${m.name} ---\nSubject: ${m.subject}\n\n${m.message}\nLinkedIn: ${m.linkedin_search}`).join("\n\n");
                    copyToClipboard(all, "all-inmails");
                  }} style={{
                    background: copyStates["all-inmails"] ? "#0d7377" : "#161b22",
                    border: "1px solid #30363d", color: copyStates["all-inmails"] ? "#fff" : "#8b949e",
                    borderRadius: 6, padding: "8px", fontSize: 12, fontFamily: "inherit", fontWeight: 600
                  }}>
                    {copyStates["all-inmails"] ? "✓ All Copied!" : "📋 Copy All InMails"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LinkedInRow({ c, copyToClipboard, copyStates }) {
  const url = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(c.name + " " + c.company)}`;
  const years = getYearsInRole(c.startDate).toFixed(1);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid #161b22" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{c.name}</span>
        <span style={{ color: "#8b949e", fontSize: 11 }}> · {c.role} · {c.company}</span>
      </div>
      <span style={{ fontSize: 10, color: "#8b949e", whiteSpace: "nowrap" }}>{years}yr</span>
      <button onClick={() => copyToClipboard(url, `li-${c.id}`)} style={{
        background: copyStates[`li-${c.id}`] ? "#10b98122" : "#161b22",
        border: `1px solid ${copyStates[`li-${c.id}`] ? "#34d39955" : "#30363d"}`,
        color: copyStates[`li-${c.id}`] ? "#34d399" : "#8b949e",
        borderRadius: 4, padding: "3px 8px", fontSize: 10, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap"
      }}>{copyStates[`li-${c.id}`] ? "✓ Copied" : "Copy URL"}</button>
      <a href={url} target="_blank" rel="noreferrer" style={{
        background: "#0A66C2", color: "#fff", borderRadius: 4, padding: "3px 8px",
        fontSize: 10, textDecoration: "none", whiteSpace: "nowrap"
      }}>LinkedIn ↗</a>
    </div>
  );
}
