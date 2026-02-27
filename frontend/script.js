const BACKEND_URL = "http://localhost:3000";

// Upload Page Logic
const form = document.getElementById("uploadForm");

if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const formData = new FormData(form);

    const response = await fetch(`${BACKEND_URL}/upload`, {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    localStorage.setItem("analysis", JSON.stringify(data.analysis));

    window.location.href = "report.html";
  });
}

// Report Page Logic
if (window.location.pathname.includes("report.html")) {

  const analysis = JSON.parse(localStorage.getItem("analysis"));

  if (!analysis) {
    alert("No analysis found. Please upload resume first.");
    window.location.href = "index.html";
  }

  document.getElementById("score").innerText =
    analysis.score_breakdown.final_score;

  analysis.technical_skills?.forEach(skill => {
    const li = document.createElement("li");
    li.innerText = skill;
    document.getElementById("skills").appendChild(li);
  });

  analysis.content_weaknesses?.forEach(point => {
    const li = document.createElement("li");
    li.innerText = point;
    document.getElementById("weakPoints").appendChild(li);
  });

  analysis.impact_analysis?.improved_bullet_suggestions?.forEach(point => {
    const li = document.createElement("li");
    li.innerText = point;
    document.getElementById("improvedBullets").appendChild(li);
  });
}