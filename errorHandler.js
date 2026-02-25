const errorHandler = (err, req, res, next) => {
    console.error('Error:', err.message);

    // Default error response
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';

    // Customize based on error type
    if (err.code === 'LIMIT_FILE_SIZE') {
        statusCode = 400;
        message = 'File too large. Maximum size is 10MB.';
    } else if (err.message.includes('Only Excel files are allowed')) {
        statusCode = 400;
        message = err.message;
    } else if (err.message.includes('Invalid or corrupted Excel file')) {
        statusCode = 400;
        message = err.message;
    }

    res.status(statusCode).json({ error: message });
};

module.exports = errorHandler;