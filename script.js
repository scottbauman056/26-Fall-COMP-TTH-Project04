// Settings --------------------------------------------------------

// Colors here for the areas drawn on the map (the sidebar key matches these)
const correctColor = "#22A447";   // green - a correct answer
const wrongColor = "#E0202E";     // red - the correct location, after a wrong answer
const guessColor = "#FF9800";     // orange - where a wrong answer was clicked


// This is to hide every label on the map, including building names and
// points of interest, so that the map can't give away the answers.
// Building outlines, walkways and lawns stay visible
const hiddenLabels = [
    { elementType: "labels", stylers: [{ visibility: "off" }] }
];


// Locations -------------------------------------------------------

// Each of the locations has its name, the rectangle that counts as a correct
// answer (bounds: the lat/long of its north, south, east, and west edges), 
// and its status for this game: "unanswered", "correct" or "wrong"
const locations = [
    {
        name: "the Asian American Activities Center",
        bounds: { north: 34.24431, south: 34.24402, east: -118.53363, west: -118.53399 },
        status: "unanswered"
    },
    {
        name: "the University Library",
        bounds: { north: 34.24031, south: 34.23963, east: -118.52860, west: -118.53006 },
        status: "unanswered"
    },
    {
        name: "Jacaranda Hall",
        bounds: { north: 34.24198, south: 34.24091, east: -118.52782, west: -118.52944 },
        status: "unanswered"
    },
    {
        name: "Sequoia Hall",
        bounds: { north: 34.24068, south: 34.24003, east: -118.52765, west: -118.52842 },
        status: "unanswered"
    },
    {
        name: "the Extended University Commons",
        bounds: { north: 34.24071, south: 34.24028, east: -118.53242, west: -118.53357 },
        status: "unanswered"
    }
];


// Page elements and game state ------------------------------------

const timerDisplay = document.querySelector("#timer");
const bestScoreDisplay = document.querySelector("#best-score");
const questionList = document.querySelector("#questions");
const finalScore = document.querySelector("#final-score");
const playAgainButton = document.querySelector("#play-again");
const questionCount = document.querySelector("#question-count");
const mapFrame = document.querySelector(".map-frame");

let map;
let currentIndex = 0;       // sets which location is being asked about
let answerAreas = [];       // every rectangle drawn this game, so that Play again can remove them

// Whether a double-click counts as an answer right now. It's false while
// a result is showing and after the game ends, so that any extra clicks can't
// answer twice or skip ahead to break the game
let acceptingClicks = false;
let startTime;
let elapsedTime = 0;        // milliseconds
let timerInterval;


// Map setup -------------------------------------------------------

// Function is called by the Maps API once it has loaded (the callback in index.html)
function initMap() {
    map = new google.maps.Map(document.getElementById("map"), {
        // Chosen Topic: Map initialization options ---------
        // center: the middle of the area the quiz covers, the west and
        //   central part of campus from Halsted St down to the University
        //   Library, so all five locations fit on the map
        // zoom: 17 is close enough to tell buildings apart. At 16 more of
        //   campus fits, but the Asian American Activities Center shrinks
        //   to a few pixels
        // mapTypeId: "roadmap" is the plain street map (the default),
        //   instead of satellite or terrain. With its labels hidden, it
        //   shows only building outlines, walkways and lawns
        center: { lat: 34.24167, lng: -118.53083 },
        zoom: 17,
        mapTypeId: "roadmap",

        // Chosen Topic: Locking the map down ---------------
        // The map has to stay put so every location stays on screen,
        // and so a double-click is always an answer, never a zoom
        gestureHandling: "none",        // no dragging to pan, no scroll-wheel or pinch zoom
        zoomControl: false,             // no + and - zoom buttons
        disableDefaultUI: true,         // hides the rest of the controls (map type, Street View, fullscreen)
        keyboardShortcuts: false,       // arrow keys and +/- don't move or zoom the map
        // A double-click normally zooms in, which would move the map
        // the moment a player answers. With double-click zoom turned off,
        // the double-click only reaches the game's own listener below
        disableDoubleClickZoom: true,
        clickableIcons: false,          // map icons can't open info windows

        styles: hiddenLabels
    });

    // Every answer is a double-click somewhere on the map
    map.addListener("dblclick", handleDoubleClick);
    // Extra functionality: Play again starts a new game without reloading the page
    playAgainButton.addEventListener("click", startGame, false);

    showBestScore();
    startGame();
}

// Called by the Maps API if the key is rejected (wrong key, or a
// restriction blocks this site), instead of leaving a blank map
function gm_authFailure() {
    finalScore.textContent = "The map couldn't load. Check the API key and its website restrictions.";
}


// Game flow -------------------------------------------------------

// This function just resets everything and then asks the first question
function startGame() {
    for (let i = 0; i < answerAreas.length; i++) {
        answerAreas[i].setMap(null);
    }
    answerAreas = [];

    for (let i = 0; i < locations.length; i++) {
        locations[i].status = "unanswered";
    }
    shuffleLocations();

    currentIndex = 0;
    questionList.innerHTML = "";
    finalScore.textContent = "";
    playAgainButton.hidden = true;
    mapFrame.classList.remove("perfect");
    finalScore.classList.remove("perfect");

    startTimer();
    askQuestion();
}

// Extra functionality: added random question order; shuffles the locations
// at the start of every game (used a Fisher-Yates shuffle), so each game asks in a different order
function shuffleLocations() {
    for (let i = locations.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = locations[i];
        locations[i] = locations[j];
        locations[j] = temp;
    }
}

// This is set up to add the current location's question to the sidebar
function askQuestion() {
    // Extra functionality: added a simple question counter
    questionCount.textContent = "Question " + (currentIndex + 1) + " of " + locations.length;

    const question = document.createElement("li");
    question.appendChild(document.createTextNode("Where is " + locations[currentIndex].name + "?"));
    questionList.appendChild(question);
    acceptingClicks = true;
}

function handleDoubleClick(e) {
    if (showClickCoordinates) {
        console.log("lat: " + e.latLng.lat().toFixed(5) + ", lng: " + e.latLng.lng().toFixed(5));
    }

    if (!acceptingClicks) {
        return;
    }
    // set to block out more answers until the next question is showing
    acceptingClicks = false;
    checkAnswer(e.latLng);
}

// This function checks whether the double-click landed inside the current location
function checkAnswer(clickedPoint) {
    const location = locations[currentIndex];
    // LatLngBounds takes the southwest corner, then the northeast corner
    const locationBounds = new google.maps.LatLngBounds(
        { lat: location.bounds.south, lng: location.bounds.west },
        { lat: location.bounds.north, lng: location.bounds.east }
    );
    const isCorrect = locationBounds.contains(clickedPoint);

    // The timer is set to stop on the last answer, not after the pause below
    if (currentIndex === locations.length - 1) {
        stopTimer();
    }

    if (isCorrect) {
        location.status = "correct";
        showResult("Your answer is correct!", "correct");
        drawArea(location.bounds, correctColor);
    } else {
        location.status = "wrong";

        // Extra functionality: calculate distance on a miss; computeDistanceBetween
        // comes from Google's geometry library (libraries=geometry in
        // index.html) and gives the meters between two points, set here as the
        // click and the middle of the correct location
        const distance = google.maps.geometry.spherical.computeDistanceBetween(clickedPoint, locationBounds.getCenter());
        showResult("Sorry, wrong location. You were about " + Math.round(distance) + " m away.", "wrong");

        // Extra functionality: drops a mark where the player guessed in orange,
        // then shows the correct location in red on a miss
        drawArea(guessArea(clickedPoint), guessColor);
        drawArea(location.bounds, wrongColor);
    }

    // A short pause added in so that the player sees the result before the next question
    setTimeout(nextQuestion, 1000);
}

// Adds the correct/wrong line under the current question
function showResult(message, resultClass) {
    const result = document.createElement("span");
    result.classList.add("result", resultClass);
    result.appendChild(document.createTextNode(message));
    questionList.lastElementChild.appendChild(result);
}

function nextQuestion() {
    currentIndex++;
    if (currentIndex < locations.length) {
        askQuestion();
    } else {
        endGame();
    }
}

function endGame() {
    // The score is derived here from each location's status
    let correctCount = 0;
    for (let i = 0; i < locations.length; i++) {
        if (locations[i].status === "correct") {
            correctCount++;
        }
    }
    const wrongCount = locations.length - correctCount;

    finalScore.textContent = correctCount + " Correct, " + wrongCount + " Incorrect";
    saveBestScore(correctCount);
    playAgainButton.hidden = false;

    // Extra functionality: if the player hits a perfect game, it flashes a green ring around the
    // map and turns the final score green (the .perfect classes in style.css)
    if (correctCount === locations.length) {
        mapFrame.classList.add("perfect");
        finalScore.classList.add("perfect");
    }
}


// Answer areas ----------------------------------------------------

// Extra functionality: this is the actual implementation of the guess mark. A small square, about 20 m
// across, centered on where the player double-clicked. At CSUN's latitude, 0.00009 degrees of latitude and
// 0.00011 degrees of longitude are each about 10 m
function guessArea(clickedPoint) {
    const lat = clickedPoint.lat();
    const lng = clickedPoint.lng();
    return { north: lat + 0.00009, south: lat - 0.00009, east: lng + 0.00011, west: lng - 0.00011 };
}

// Draws a rectangle on the map in the given color, and also fades it in
function drawArea(bounds, color) {
    const answerArea = new google.maps.Rectangle({
        map: map,
        bounds: bounds,
        strokeColor: color,
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor: color,
        fillOpacity: 0,
        // This lets later double-clicks pass through an existing rectangle to the map,
        // so that the player can still answer anywhere, even on top of it
        clickable: false
    });
    answerAreas.push(answerArea);

    // Extra functionality: a simple fade-in animation where it raises the fill opacity
    // a little every 30 ms until it reaches 0.35
    let opacity = 0;
    const fade = setInterval(function () {
        opacity += 0.05;
        answerArea.setOptions({ fillOpacity: opacity });
        if (opacity >= 0.35) {
            clearInterval(fade);
        }
    }, 30);
}


// Timer -----------------------------------------------------------

// Extra functionality: simple timer added in, starting with the first question and stopping
// on the last answer

// Adds a leading zero to numbers 9 or below, for the 00:00 look I prefer
function leadingZero(time) {
    if (time <= 9) {
        time = "0" + time;
    }
    return time;
}

function formatTime(milliseconds) {
    const minutes = Math.floor(milliseconds / 60000);
    const seconds = Math.floor(milliseconds / 1000) % 60;
    return leadingZero(minutes) + ":" + leadingZero(seconds);
}

function startTimer() {
    clearInterval(timerInterval);
    startTime = new Date();
    elapsedTime = 0;
    timerDisplay.textContent = "00:00";
    timerInterval = setInterval(updateTimer, 250);
}

function updateTimer() {
    // Time from the clock, so that the timer doesn't drift if the interval runs late
    elapsedTime = new Date() - startTime;
    timerDisplay.textContent = formatTime(elapsedTime);
}

function stopTimer() {
    updateTimer();
    clearInterval(timerInterval);
}


// High score ------------------------------------------------------

// Extra functionality: A best score tracker,
// The best game is the one with the most correct answers with ties going to
// the faster time. It's saved in localStorage as JSON, so that it lasts
// after the page is closed
function loadBestScore() {
    return JSON.parse(localStorage.getItem("csunMapQuizBest"));
}

function saveBestScore(correctCount) {
    const best = loadBestScore();
    const isNewBest = best === null ||
        correctCount > best.correct ||
        (correctCount === best.correct && elapsedTime < best.time);

    if (isNewBest) {
        localStorage.setItem("csunMapQuizBest", JSON.stringify({ correct: correctCount, time: elapsedTime }));
        finalScore.textContent += " (new best!)";
        showBestScore();
    }
}

function showBestScore() {
    const best = loadBestScore();
    if (best !== null) {
        bestScoreDisplay.textContent = best.correct + " of " + locations.length + " in " + formatTime(best.time);
    }
}
