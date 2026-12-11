
const annees = ["2009", "2011", "2013", "2015", "2017", "2019", "2021"];

const width = 800;
const height = 800;

let anneeCourante = "2009";
let json;

// Création du SVG
const svg = d3.select("#carte")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("width", "100%")
    .style("max-width", "800px");

// Projection cartographique
const projection = d3.geoConicConformal()
    .center([2.454071, 46.279229])
    .scale(2800)
    .translate([width / 2, height / 2]);

const path = d3.geoPath().projection(projection);

// Échelle de couleurs
const color = d3.scaleSequential(d3.interpolateYlGnBu);

// Tooltip
const tooltip = d3.select("#tooltip");

// Chargement du GeoJSON et du fichier CSV
Promise.all([
    d3.json("data/departements.geojson"),
    d3.csv("data/dechets.csv")
])
.then(([geo, data]) => {

    json = geo;

    // Nettoyage et préparation des données
    const cleanData = data.map(row => ({
        annee: String(row.ANNEE).trim(),
        departement: String(row.C_DEPT).trim(),
        type: String(row.L_TYP_REG_DECHET).trim(),
        tonnage: parseFloat(
            String(row.TONNAGE_T).replace(",", ".")
        )
    }))
    .filter(row =>
        row.type === "DEEE" &&
        annees.includes(row.annee) &&
        Number.isFinite(row.tonnage)
    );

    console.log("Données nettoyées :", cleanData);

    // Vérification des données
    if (cleanData.length === 0) {
        throw new Error("Aucune donnée DEEE valide trouvée.");
    }

    // Regroupement des tonnages par département et par année
    const agg = d3.rollup(
        cleanData,
        v => d3.sum(v, d => d.tonnage),
        d => d.departement,
        d => d.annee
    );

    // Jointure des données CSV avec le GeoJSON
    json.features.forEach(feature => {

        const codeDept = String(feature.properties.code);

        const valeurs = agg.get(codeDept) || new Map();

        // Dictionnaire des valeurs pour chaque année
        feature.properties.valeursParAnnee = {};

        annees.forEach(annee => {
            feature.properties.valeursParAnnee[annee] =
                valeurs.has(annee) ? valeurs.get(annee) : null;
        });
    });

    // Calcul dynamique des valeurs minimales et maximales
    const toutesLesValeurs = Array.from(agg.values())
        .flatMap(departements => Array.from(departements.values()));

    const min = d3.min(toutesLesValeurs);
    const max = d3.max(toutesLesValeurs);

    color.domain([min, max]);

    console.log("Valeur minimale :", min);
    console.log("Valeur maximale :", max);

    // Dessin initial de la carte
    svg.selectAll("path")
        .data(json.features)
        .join("path")
        .attr("d", path)
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 0.5)
        .style("fill", "#eee")

        // Affichage du tooltip au survol
        .on("mouseover", function(event, d) {

            const valeur = d.properties.valeursParAnnee[anneeCourante];

            tooltip
                .style("opacity", 1)
                .html(
                    "<strong>" + d.properties.nom + "</strong> : " +
                    (valeur !== null
                        ? valeur.toFixed(2) + " t"
                        : "Pas de donnée")
                );
        })

        // Déplacement du tooltip avec la souris
        .on("mousemove", function(event) {

            tooltip
                .style("left", (event.pageX + 10) + "px")
                .style("top", (event.pageY - 15) + "px");
        })

        // Masquer le tooltip
        .on("mouseout", function() {
            tooltip.style("opacity", 0);
        });

    // Affichage de la carte pour l'année initiale
    drawMap(anneeCourante);

})
.catch(error => {
    console.error("Erreur lors du chargement des données :", error);
});


// Fonction de mise à jour de la carte selon l'année
function drawMap(annee) {

    anneeCourante = annee;

    svg.selectAll("path")
        .data(json.features)
        .transition()
        .duration(400)
        .style("fill", function(d) {

            const valeur = d.properties.valeursParAnnee[annee];

            return valeur !== null
                ? color(valeur)
                : "#eee";
        });
}


// Gestion du slider temporel
const slider = d3.select("#slider");

slider.property("value", 0);

d3.select("#annee-label").text(annees[0]);

slider.on("input", function() {

    const annee = annees[this.value];

    // Mise à jour de l'étiquette
    d3.select("#annee-label").text(annee);

    // Mise à jour de la carte
    drawMap(annee);
});
