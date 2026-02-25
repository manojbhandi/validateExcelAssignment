const express = require("express");
const multer = require("multer");
const XLSX = require("xlsx");
const db = require("./db");
const cors = require("cors");
const fs = require("fs");
const errorHandler = require("./errorHandler");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({
    dest: "uploads/",
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
            file.mimetype === 'application/vnd.ms-excel') {
            cb(null, true);
        } else {
            cb(new Error('Only Excel files are allowed!'), false);
        }
    }
});

app.get("/", (req, res) => {
    return res.json({
        suuccess: true,
        message: "Welcome to the Excel Upload API"
    })
})

app.get("/records", (req, res, next) => {
    db.all(`SELECT * FROM users ORDER BY phone DESC`, [], (err, rows) => {
        if (err) {
            console.error('Error querying database:', err.message);
            return next(err);
        }
        return res.json({
            success: true,
            count: rows.length,
            records: rows
        });
    });
});

app.post("/upload", upload.single("file"), async (req, res, next) => {
    try {
        if (!req.file) {
            const err = new Error('No file uploaded');
            err.statusCode = 400;
            return next(err);
        }

        let workbook;
        try {
            workbook = XLSX.readFile(req.file.path);
        } catch (xlsxError) {
            const err = new Error('Invalid or corrupted Excel file');
            err.statusCode = 400;
            return next(err);
        }
        const sheetName = workbook.SheetNames[0];
        const sheetData = XLSX.utils.sheet_to_json(
            workbook.Sheets[sheetName]
        );

        if (sheetData.length === 0) {
            const err = new Error('No data found in the file');
            err.statusCode = 400;
            return next(err);
        }

        for (const row of sheetData) {

            const cleanedRow = {};

            Object.keys(row).forEach(key => {
                cleanedRow[key.trim()] = row[key];
            });

            const Phone = cleanedRow.Phone;
            const Name = cleanedRow.Name;
            const Gender = cleanedRow.Gender;
            const Age = cleanedRow.Age;
            const City = cleanedRow.City;

            console.log("Processing:", { Phone, Name, Gender, Age, City });

            if (!Phone || !Name) {
                const err = new Error(`Missing required fields. Phone and Name are required. Found: Phone: "${Phone}", Name: "${Name}"`);
                err.statusCode = 400;
                return next(err);
            }
            if (typeof Age !== 'number' || Age < 0 || Age > 120) {
                const err = new Error('Invalid age');
                err.statusCode = 400;
                return next(err);
            }
            if (!['M', 'F', 'Male', 'Female'].includes(Gender?.toLowerCase())) Gender = null;
            const existingRecord = await new Promise((resolve, reject) => {
                db.get(`SELECT id FROM users WHERE phone = ? `, [Phone], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (existingRecord) {
                const err = new Error(`Duplicate phone found: ${Phone}`);
                err.statusCode = 400;
                return next(err);
            }

            try {
                await new Promise((resolve, reject) => {
                    db.run(
                        `INSERT INTO users(phone, name, gender, age, city)
               VALUES(?,?,?,?,?)`,
                        [Phone, Name, Gender, Age, City],
                        function (err) {
                            if (err) {
                                reject(err);
                            } else {
                                resolve();
                            }
                        }
                    );
                });
            } catch (err) {
                console.log(`Unexpected error inserting record with phone ${Phone}: `, err.message);
                const error = new Error(`Unexpected error processing phone ${Phone}: ${err.message}`);
                error.statusCode = 500;
                return next(error);
            }
        }

        fs.unlink(req.file.path, (err) => {
            if (err) console.error('Error deleting uploaded file:', err);
        });

        res.json({ message: "Excel uploaded successfully!" });

    } catch (error) {
        console.error(error);
        if (error.message.includes('Invalid or corrupted')) {
            error.statusCode = 400;
        }
        next(error);
    }
});

app.use(express.static("public"));

app.use(errorHandler);

app.listen(process.env.PORT, () =>
    console.log(`Server running on port ${process.env.PORT || 3000} `)
);