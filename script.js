const annees = ["2009", "2011", "2013", "2015", "2017", "2019", "2021"];
const width = 800, height = 800;
let anneeCourante = annees[0];

const svg = d3.select("#carte").append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .style("max-width", "800px");

// Q1 : projection
const projection = d3.geoConicConformal()
  .center([2.454071, 46.279229])
  .scale(2800)
  .translate([width / 2, height / 2]);
const path = d3.geoPath().projection(projection);

const color = d3.scaleSequential(d3.interpolateYlGnBu);
const tooltip = d3.select("#tooltip");
let json;

Promise.all([
  d3.json("data/departements.geojson"),
  d3.csv("data/dechets.csv")   // si séparateur ";" : d3.dsv(";", "data/dechets.csv")
]).then(([geo, data]) => {
  json = geo;

  // Q2/Q3 : filtre sur le type de déchet
  const clean = data.filter(r => r.L_TYP_REG_DECHET === "DEEE");

  // Q6 : somme par département puis par année
  const agg = d3.rollup(
    clean,
    v => d3.sum(v, d => parseFloat(String(d.TONNAGE_T).replace(",", ".")) || 0),
    d => d.DEPARTEMENT.padStart(2, "0"),
    d => d.ANNEE
  );

  json.features.forEach(f => {
    const parAnnee = agg.get(f.properties.code) || new Map();
    f.properties.valeursParAnnee = Object.fromEntries(
      annees.map(a => [a, parAnnee.get(a) ?? 0])
    );
  });

  // Q4 : domaine dynamique
  const [min, max] = d3.extent(
    json.features.flatMap(f => Object.values(f.properties.valeursParAnnee))
  );
  color.domain([min, max]);

  // Dessin initial + Q5 : tooltip
  svg.selectAll("path")
    .data(json.features)
    .join("path")
    .attr("d", path)
    .on("mouseover", function (event, d) {
      tooltip.style("opacity", 1)
        .html("<strong>" + d.properties.nom + "</strong> : " +
              Math.round(d.properties.valeursParAnnee[anneeCourante]) + " t");
    })
    .on("mousemove", function (event) {
      tooltip.style("left", (event.pageX + 10) + "px")
             .style("top", (event.pageY - 15) + "px");
    })
    .on("mouseout", () => tooltip.style("opacity", 0));

  drawMap(anneeCourante);
});

// Q7 : fonction de mise à jour
function drawMap(annee) {
  anneeCourante = annee;
  svg.selectAll("path")
    .data(json.features)
    .join("path")
    .transition().duration(400)
    .style("fill", d => {
      const val = d.properties.valeursParAnnee[annee];
      return val ? color(val) : "#eee";
    });
}

// Q8 : slider
d3.select("#slider").on("input", function () {
  const annee = annees[this.value];
  d3.select("#annee-label").text(annee);
  drawMap(annee);
});