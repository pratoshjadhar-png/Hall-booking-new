const path = require("path");

module.exports = {
    apps: [
        {
            name: "hall-backend",
            script: "start_backend.bat",
            cwd: path.join(__dirname, "backend")
        },
        {
            name: "hall-frontend",
            script: "start_frontend.bat",
            cwd: path.join(__dirname, "frontend")
        }
    ]
};
