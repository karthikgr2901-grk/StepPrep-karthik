const mongoose = require('mongoose');

async function deleteSubjectCascade(userId, subjectId) {
  const modelNames = Object.keys(mongoose.models);

  const topicIds = mongoose.models.Topic
    ? await mongoose.models.Topic.find({ user: userId, subject: subjectId }).distinct('_id')
    : [];

  const ops = [];

  if (mongoose.models.Exam) {
    ops.push(mongoose.models.Exam.deleteMany({ user: userId, subject: subjectId }));
  }
  if (mongoose.models.Unit) {
    ops.push(mongoose.models.Unit.deleteMany({ user: userId, subject: subjectId }));
  }
  if (mongoose.models.Topic) {
    ops.push(mongoose.models.Topic.deleteMany({ user: userId, subject: subjectId }));
  }
  if (mongoose.models.Note) {
    ops.push(mongoose.models.Note.deleteMany({ user: userId, subject: subjectId }));
  }
  if (mongoose.models.Session) {
    ops.push(mongoose.models.Session.deleteMany({ user: userId, subject: subjectId }));
  }
  if (mongoose.models.TestAttempt) {
    ops.push(mongoose.models.TestAttempt.deleteMany({ user: userId, subject: subjectId }));
  }
  if (topicIds.length > 0) {
    if (mongoose.models.Flashcard && modelNames.includes('Flashcard')) {
      ops.push(mongoose.models.Flashcard.deleteMany({ user: userId, topic: { $in: topicIds } }));
    }
    if (mongoose.models.QuestionLog && modelNames.includes('QuestionLog')) {
      ops.push(mongoose.models.QuestionLog.deleteMany({ user: userId, topic: { $in: topicIds } }));
    }
    if (mongoose.models.StudyLog && modelNames.includes('StudyLog')) {
      ops.push(mongoose.models.StudyLog.deleteMany({ user: userId, topic: { $in: topicIds } }));
    }
  }

  await Promise.all(ops);
}

module.exports = {
  deleteSubjectCascade,
};
