
const annees = ["2009", "2011", "2013", "2015", "2017", "2019", "2021"];

const width = 800;
const height = 800;

let donnees = [];
let departements = [];

// Vérification des éléments HTML
if (!document.querySelector("#carte") ||
    !document.querySelector("#type-filtre") ||
    !document.querySelector("#annee-filtre") ||
    !document.querySelector("#total-tonnage") ||
    !document.querySelector("#tooltip")) {
    console.error("Erreur : un ou plusieurs éléments HTML sont manquants.");
}

// Création du SVG
const svg = d3.select("#carte")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", "100%")
    .attr("height", "100%");

// Projection géographique
const projection = d3.geoConicConformal()
    .center([2.454071, 46.279229])
    .scale(2800)
    .translate([width / 2, height / 2]);

const path = d3.geoPath().projection(projection);

// Sélection des éléments HTML
const tooltip = d3.select("#tooltip");
const selectType = d3.select("#type-filtre");
const selectAnnee = d3.select("#annee-filtre");

// Normalisation des codes départementaux
function normaliserCode(code) {
    const valeur = String(code).trim();

    // Conserve les codes corses et les autres codes non numériques
    if (/^\d+$/.test(valeur)) {
        return valeur.padStart(2, "0");
    }

    return valeur;
}

// Chargement des fichiers
d3.json("data/departements.geojson")
    .then(geojson => {

        console.log("GeoJSON chargé :", geojson);

        if (!geojson || !Array.isArray(geojson.features)) {
            throw new Error("Le fichier GeoJSON ne contient pas de tableau features.");
        }

        departements = geojson.features;

        return d3.csv("data/dechets.csv");
    })
    .then(csv => {

        console.log("CSV chargé :", csv);
        console.log("Nombre de lignes :", csv.length);

        if (!csv || csv.length === 0) {
            throw new Error("Le fichier CSV est vide.");
        }

        // Vérification des colonnes nécessaires
        const colonnes = [
            "ANNEE",
            "C_DEPT",
            "L_TYP_REG_DECHET",
            "TONNAGE_T"
        ];

        colonnes.forEach(colonne => {
            if (!(colonne in csv[0])) {
                throw new Error("Colonne manquante dans le CSV : " + colonne);
            }
        });

        // Préparation des données
        donnees = csv.map(d => ({
            annee: String(d.ANNEE).trim(),
            departement: normaliserCode(d.C_DEPT),
            type: String(d.L_TYP_REG_DECHET).trim(),
            tonnage: parseFloat(
                String(d.TONNAGE_T).replace(",", ".").trim()
            ) || 0
        }));

        // Vérification des données
        console.log("Données préparées :", donnees);
        console.log("Départements :", departements.length);

        // Vérification des propriétés du GeoJSON
        if (departements.length > 0) {
            console.log("Exemple de département :", departements[0].properties);
        }

        // Remplissage du filtre des types
        const types = [...new Set(donnees.map(d => d.type))].sort();

        selectType.selectAll("option.type")
            .data(types)
            .enter()
            .append("option")
            .attr("class", "type")
            .attr("value", d => d)
            .text(d => d);

        // Remplissage du filtre des années
        selectAnnee.selectAll("option.annee")
            .data(annees)
            .enter()
            .append("option")
            .attr("class", "annee")
            .attr("value", d => d)
            .text(d => d);

        // Dessin initial de la carte
        dessinerCarte();

        // Écoute des changements de filtres
        selectType.on("change", dessinerCarte);
        selectAnnee.on("change", dessinerCarte);

    })
    .catch(error => {

        console.error("ERREUR DE CHARGEMENT :", error);

        d3.select("#total-tonnage")
            .text("Erreur : " + error.message);

        alert("Erreur lors du chargement des données : " + error.message);
    });


// Fonction principale de la carte
function dessinerCarte() {

    const typeChoisi = selectType.property("value");
    const anneeChoisie = selectAnnee.property("value");

    // Filtrage des données
    const donneesFiltrees = donnees.filter(d => {

        const bonType =
            typeChoisi === "Tous" || d.type === typeChoisi;

        const bonneAnnee =
            anneeChoisie === "Toutes" || d.annee === anneeChoisie;

        return bonType && bonneAnnee;
    });

    // Calcul du tonnage par département
    const totaux = d3.rollup(
        donneesFiltrees,
        v => d3.sum(v, d => d.tonnage),
        d => d.departement
    );

    // Association du tonnage aux départements
    departements.forEach(d => {

        const code = normaliserCode(d.properties.code);

        d.tonnage = totaux.get(code) || 0;
    });

    // Calcul du maximum pour l'échelle de couleurs
    const maximum = d3.max(departements, d => d.tonnage) || 1;

    const couleur = d3.scaleSequential()
        .domain([0, maximum])
        .interpolator(d3.interpolateYlGnBu);

    // Dessin des départements
    const cartes = svg.selectAll(".departement")
        .data(departements, d => d.properties.code);

    cartes.exit().remove();

    const nouvellesCartes = cartes.enter()
        .append("path")
        .attr("class", "departement");

    nouvellesCartes.merge(cartes)
        .attr("d", path)
        .transition()
        .duration(500)
        .attr("fill", d =>
            d.tonnage > 0 ? couleur(d.tonnage) : "#eeeeee"
        );

    // Infobulle au survol
    svg.selectAll(".departement")
        .on("mouseover", function(event, d) {

            d3.select(this)
                .attr("stroke", "#222")
                .attr("stroke-width", 1.5);

            const nom = d.properties.nom || "Département inconnu";
            const code = d.properties.code;

            tooltip
                .style("opacity", 1)
                .html(`
                    <strong>${nom}</strong><br>
                    Département : ${code}<br>
                    Tonnage : ${d3.format(",.2f")(d.tonnage)} tonnes
                `);
        })
        .on("mousemove", function(event) {

            tooltip
                .style("left", (event.pageX + 15) + "px")
                .style("top", (event.pageY + 15) + "px");
        })
        .on("mouseout", function() {

            d3.select(this)
                .attr("stroke", "white")
                .attr("stroke-width", 0.5);

            tooltip.style("opacity", 0);
        });

    // Calcul du tonnage total
    const total = d3.sum(
        donneesFiltrees,
        d => d.tonnage
    );

    // Affichage du résultat
    const nomType = typeChoisi === "Tous"
        ? "Tous les types de déchets"
        : typeChoisi;

    const nomAnnee = anneeChoisie === "Toutes"
        ? "Toutes les années"
        : anneeChoisie;

    d3.select("#total-tonnage")
        .html(`
            <strong>${nomType}</strong> — ${nomAnnee}<br>
            Tonnage total :
            <strong>${d3.format(",.2f")(total)} tonnes</strong>
        `);

    console.log("Filtre appliqué :", {
        type: typeChoisi,
        annee: anneeChoisie,
        total: total
    });
}
