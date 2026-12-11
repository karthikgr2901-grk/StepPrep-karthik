const Subject = require('../models/Subject');
const Unit = require('../models/Unit');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { extractTextFromUpload, parseSyllabusText } = require('../services/syllabusParser');

async function parseSyllabus(req, res, next) {
  try {
    let rawText = req.body?.text || '';
    if (req.file) {
      rawText = await extractTextFromUpload(req.file);
    }

    if (!rawText || !rawText.trim()) {
      return next(
        new ApiError(400, 'Paste syllabus text or upload a PDF, TXT, or DOCX file', null, 'EMPTY_SYLLABUS')
      );
    }

    const units = parseSyllabusText(rawText);
    if (units.length === 0) {
      return next(
        new ApiError(
          422,
          'Could not detect units or topics from the provided syllabus text.',
          null,
          'PARSE_EMPTY'
        )
      );
    }

    return sendSuccess(res, { draft: { units } });
  } catch (err) {
    return next(err);
  }
}

async function confirmSyllabus(req, res, next) {
  try {
    const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }

    let existingUnitCount = await Unit.countDocuments({ user: req.userId, subject: subject._id });
    const createdUnits = [];
    const createdTopics = [];

    for (const draftUnit of req.body.units) {
      const unit = await Unit.create({
        user: req.userId,
        subject: subject._id,
        title: draftUnit.title,
        order: existingUnitCount,
      });
      existingUnitCount += 1;
      createdUnits.push(unit);

      let topicOrder = 0;
      for (const draftTopic of draftUnit.topics) {
        const topic = await Topic.create({
          user: req.userId,
          subject: subject._id,
          unit: unit._id,
          title: draftTopic.title,
          estimatedHours: draftTopic.estimatedHours,
          difficulty: draftTopic.difficulty,
          weightage: draftTopic.weightage,
          importance: draftTopic.importance,
          status: 'not_started',
          confidence: 3,
          order: topicOrder,
        });
        topicOrder += 1;
        createdTopics.push(topic);
      }
    }

    return sendSuccess(res, { units: createdUnits, topics: createdTopics }, 201);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  parseSyllabus,
  confirmSyllabus,
};
