import { useCallback, useEffect, useMemo, useState } from 'react';
import { ResetDialog } from '../features/reset/ResetDialog';
import { Link, useParams } from 'react-router-dom';
import { DotsSixVertical } from '@phosphor-icons/react';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  GlassSurface,
  Input,
  Modal,
  Select,
  SkeletonLines,
  Textarea,
  useToast,
} from '../components';
import { syllabusApi } from '../api/syllabusApi';
import './SubjectSyllabusPage.css';

const STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'studied', label: 'Studied' },
  { value: 'revised', label: 'Revised' },
];

const IMPORTANCE_OPTIONS = [
  { value: 'must-know', label: 'Must-know' },
  { value: 'should-know', label: 'Should-know' },
  { value: 'nice-to-know', label: 'Nice-to-know' },
];

function DependencyBranch({ topic, childrenMap, depth = 0, visited = new Set() }) {
  if (visited.has(topic._id)) return null;
  const nextVisited = new Set(visited);
  nextVisited.add(topic._id);
  const dependents = childrenMap.get(topic._id) || [];

  return (
    <li>
      <div className="row-wrap text-sm">
        <span className="font-medium">{topic.title}</span>
        <Badge tone={topic.status === 'studied' || topic.status === 'revised' ? 'success' : 'neutral'}>
          {topic.status.replace('_', ' ')}
        </Badge>
        <span className="text-xs text-muted mono">{topic.estimatedHours}h</span>
      </div>
      {dependents.length > 0 && depth < 6 && (
        <ul className="sp-dep-tree">
          {dependents.map((child) => (
            <DependencyBranch
              key={child._id}
              topic={child}
              childrenMap={childrenMap}
              depth={depth + 1}
              visited={nextVisited}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function SubjectSyllabusPage() {
  const { id: subjectId } = useParams();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [subject, setSubject] = useState(null);
  const [units, setUnits] = useState([]);
  const [topics, setTopics] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [showGraphView, setShowGraphView] = useState(false);

  // Unit & Topic Modals
  const [unitTitle, setUnitTitle] = useState('');
  const [addingUnit, setAddingUnit] = useState(false);
  const [topicModalUnitId, setTopicModalUnitId] = useState(null);
  const [newTopic, setNewTopic] = useState({
    title: '',
    estimatedHours: 2,
    difficulty: 3,
    weightage: 10,
    importance: 'should-know',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Bulk mark studied modal
  const [bulkConfidence, setBulkConfidence] = useState(4);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Prerequisite editor modal
  const [prereqTopic, setPrereqTopic] = useState(null);
  const [prereqSelection, setPrereqSelection] = useState([]);
  const [prereqSearch, setPrereqSearch] = useState('');
  const [prereqError, setPrereqError] = useState('');
  const [prereqSaving, setPrereqSaving] = useState(false);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFile, setImportFile] = useState(null);
  const [draftUnits, setDraftUnits] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [confirmingImport, setConfirmingImport] = useState(false);

  const [clearOpen, setClearOpen] = useState(false);

  // Drag state
  const [draggedTopicId, setDraggedTopicId] = useState(null);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await syllabusApi.getSubjectGraph(subjectId);
      setSubject(data.subject);
      setUnits(data.units || []);
      setTopics(data.topics || []);
      setSuggestions(data.suggestions || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const progress = useMemo(() => {
    const total = topics.length;
    if (total === 0) {
      return { studiedPct: 0, revisedPct: 0, weightedCoveragePct: 0 };
    }
    const studiedCount = topics.filter(
      (t) => t.status === 'studied' || t.status === 'revised'
    ).length;
    const revisedCount = topics.filter((t) => t.status === 'revised').length;
    const totalWeight = topics.reduce((sum, t) => sum + Number(t.weightage || 0), 0);
    const coveredWeight = topics
      .filter((t) => t.status === 'studied' || t.status === 'revised')
      .reduce((sum, t) => sum + Number(t.weightage || 0), 0);

    return {
      studiedPct: Math.round((studiedCount / total) * 100),
      revisedPct: Math.round((revisedCount / total) * 100),
      weightedCoveragePct:
        totalWeight > 0 ? Math.round((coveredWeight / totalWeight) * 100) : Math.round((studiedCount / total) * 100),
    };
  }, [topics]);

  const topicMap = useMemo(() => {
    const m = new Map();
    topics.forEach((t) => m.set(t._id, t));
    return m;
  }, [topics]);

  const { rootTopics, childrenMap } = useMemo(() => {
    const cMap = new Map();
    const roots = [];
    topics.forEach((t) => {
      if (!t.prerequisites || t.prerequisites.length === 0) {
        roots.push(t);
      } else {
        t.prerequisites.forEach((pid) => {
          if (!cMap.has(pid)) cMap.set(pid, []);
          cMap.get(pid).push(t);
        });
      }
    });
    return { rootTopics: roots, childrenMap: cMap };
  }, [topics]);

  const handleAddUnit = async (e) => {
    e.preventDefault();
    if (!unitTitle.trim()) return;
    setAddingUnit(true);
    try {
      await syllabusApi.createUnit({ subject: subjectId, title: unitTitle.trim() });
      setUnitTitle('');
      toast.success('Unit added');
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAddingUnit(false);
    }
  };

  const handleAddTopic = async (e) => {
    e.preventDefault();
    if (!newTopic.title.trim() || !topicModalUnitId) return;
    try {
      await syllabusApi.createTopic({
        subject: subjectId,
        unit: topicModalUnitId,
        title: newTopic.title.trim(),
        estimatedHours: Number(newTopic.estimatedHours),
        difficulty: Number(newTopic.difficulty),
        weightage: Number(newTopic.weightage),
        importance: newTopic.importance,
      });
      setTopicModalUnitId(null);
      setNewTopic({
        title: '',
        estimatedHours: 2,
        difficulty: 3,
        weightage: 10,
        importance: 'should-know',
      });
      toast.success('Topic added');
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleTopicFieldChange = async (topicId, patch) => {
    try {
      const data = await syllabusApi.updateTopic(topicId, patch);
      setTopics((prev) => prev.map((t) => (t._id === topicId ? data.topic : t)));
      toast.success('Topic updated');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReorderTopic = async (unitId, topicId, targetIndex) => {
    const unitTopics = topics
      .filter((t) => t.unit === unitId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const currentIndex = unitTopics.findIndex((t) => t._id === topicId);
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= unitTopics.length) return;

    const reordered = [...unitTopics];
    const [moved] = reordered.splice(currentIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    try {
      await Promise.all(
        reordered.map((t, idx) =>
          t.order !== idx ? syllabusApi.updateTopic(t._id, { order: idx }) : Promise.resolve()
        )
      );
      await loadGraph();
      toast.success('Topic order updated');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDropOnTopic = async (unitId, targetTopicId) => {
    if (!draggedTopicId || draggedTopicId === targetTopicId) return;
    const unitTopics = topics
      .filter((t) => t.unit === unitId)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const targetIdx = unitTopics.findIndex((t) => t._id === targetTopicId);
    if (targetIdx !== -1) {
      await handleReorderTopic(unitId, draggedTopicId, targetIdx);
    }
    setDraggedTopicId(null);
  };

  const handleBulkMarkStudied = async () => {
    if (selectedIds.length === 0) return;
    try {
      await syllabusApi.bulkStatus({
        topicIds: selectedIds,
        status: 'studied',
        confidence: Number(bulkConfidence),
      });
      toast.success(`Marked ${selectedIds.length} topics as studied`);
      setSelectedIds([]);
      setBulkModalOpen(false);
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleMarkUnitStudied = async (unitId) => {
    const unitTopicIds = topics.filter((t) => t.unit === unitId).map((t) => t._id);
    if (unitTopicIds.length === 0) return;
    try {
      await syllabusApi.bulkStatus({
        topicIds: unitTopicIds,
        status: 'studied',
        confidence: 4,
      });
      toast.success('Marked unit as studied');
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openPrereqModal = (topic) => {
    setPrereqTopic(topic);
    setPrereqSelection(topic.prerequisites || []);
    setPrereqSearch('');
    setPrereqError('');
  };

  const handleSavePrereqs = async () => {
    if (!prereqTopic) return;
    setPrereqSaving(true);
    setPrereqError('');
    try {
      await syllabusApi.updatePrerequisites(prereqTopic._id, prereqSelection);
      toast.success('Prerequisites saved');
      setPrereqTopic(null);
      await loadGraph();
    } catch (err) {
      setPrereqError(err.message);
      toast.error(err.message);
    } finally {
      setPrereqSaving(false);
    }
  };

  const handleAcceptSuggestion = async (suggestion) => {
    const target = topicMap.get(suggestion.topicId);
    if (!target) return;
    const nextPrereqs = [...new Set([...(target.prerequisites || []), suggestion.suggestedPrereqId])];
    try {
      await syllabusApi.updatePrerequisites(target._id, nextPrereqs);
      toast.success(`Added prerequisite "${suggestion.suggestedPrereqTitle}"`);
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleParseSyllabus = async (e) => {
    e.preventDefault();
    setParsing(true);
    try {
      const data = await syllabusApi.parseSyllabus({
        text: importText,
        file: importFile,
      });
      setDraftUnits(data.draft.units);
      toast.success('Syllabus parsed. Review the draft below before saving.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!draftUnits || draftUnits.length === 0) return;
    setConfirmingImport(true);
    try {
      await syllabusApi.confirmSyllabus({
        subject: subjectId,
        units: draftUnits,
      });
      toast.success('Syllabus imported');
      setImportOpen(false);
      setDraftUnits(null);
      setImportText('');
      setImportFile(null);
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConfirmingImport(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'unit') {
        await syllabusApi.deleteUnit(deleteTarget.item._id);
        toast.success('Unit deleted');
      } else {
        await syllabusApi.deleteTopic(deleteTarget.item._id);
        toast.success('Topic deleted');
      }
      setDeleteTarget(null);
      await loadGraph();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (loadError || !subject) {
    return (
      <EmptyState
        title="Could not load syllabus"
        description={loadError || 'Subject not found.'}
        action={
          <Link to="/app/exams" className="sp-btn sp-btn--primary">
            Back to exams
          </Link>
        }
      />
    );
  }

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <div className="text-xs text-muted">
            <Link to="/app/exams">Exams & Subjects</Link> / {subject.code || 'Syllabus'}
          </div>
          <h1 style={{ marginBottom: 0 }}>{subject.name} Syllabus</h1>
        </div>
        <div className="row-wrap">
          <Button onClick={() => setImportOpen(true)}>Import syllabus</Button>
          <Button onClick={() => setClearOpen(true)} disabled={topics.length === 0 && units.length === 0}>
            Clear syllabus
          </Button>
          <Button onClick={() => setShowGraphView((v) => !v)}>
            {showGraphView ? 'Show syllabus tree' : 'Show dependency view'}
          </Button>
          {selectedIds.length > 0 && (
            <Button variant="primary" onClick={() => setBulkModalOpen(true)}>
              Mark {selectedIds.length} studied
            </Button>
          )}
        </div>
      </div>

      <section className="surface-panel stack-3">
        <div className="row-between text-sm">
          <div>
            <strong>Progress:</strong>{' '}
            <span className="mono">{progress.studiedPct}% studied</span>,{' '}
            <span className="mono">{progress.revisedPct}% revised</span>,{' '}
            <span className="mono">{progress.weightedCoveragePct}% weighted by marks</span>
          </div>
          <span className="text-xs text-muted mono">{topics.length} topics</span>
        </div>
        <div className="sp-progress-bar" aria-label="Weighted syllabus coverage">
          <div
            className="sp-progress-bar__fill"
            style={{ width: `${progress.weightedCoveragePct}%` }}
          />
        </div>
      </section>

      <form onSubmit={handleAddUnit} className="surface-panel row-wrap">
        <div style={{ flex: 1, minWidth: '220px' }}>
          <Input
            aria-label="New unit title"
            placeholder="Add unit or module (e.g. Unit 1: Differential Calculus)"
            value={unitTitle}
            onChange={(e) => setUnitTitle(e.target.value)}
          />
        </div>
        <Button type="submit" variant="primary" loading={addingUnit}>
          Add unit
        </Button>
      </form>

      {showGraphView ? (
        <GlassSurface level="dense" className="p-5 stack-4">
          <h2>Prerequisite trail (SVG waypoints & dependency tree)</h2>
          {topics.length === 0 ? (
            <p className="text-sm text-muted">Add topics to inspect prerequisite dependencies.</p>
          ) : (
            <div className="stack-4">
              {/* SVG waypoint trail diagram */}
              <div style={{ overflowX: 'auto' }}>
                <svg
                  width={Math.max(560, topics.length * 190)}
                  height="150"
                  role="img"
                  aria-label="Prerequisite trail SVG diagram"
                >
                  {topics.map((t, idx) => {
                    const x1 = 90 + idx * 185;
                    const y1 = idx % 2 === 0 ? 52 : 98;
                    return (t.prerequisites || []).map((pid) => {
                      const pIdx = topics.findIndex((x) => x._id === pid);
                      if (pIdx === -1) return null;
                      const x0 = 90 + pIdx * 185;
                      const y0 = pIdx % 2 === 0 ? 52 : 98;
                      return (
                        <path
                          key={`${pid}-${t._id}`}
                          d={`M ${x0} ${y0} C ${(x0 + x1) / 2} ${y0}, ${(x0 + x1) / 2} ${y1}, ${x1} ${y1}`}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth="2"
                          strokeDasharray="4 4"
                        />
                      );
                    });
                  })}
                  {topics.map((t, idx) => {
                    const cx = 90 + idx * 185;
                    const cy = idx % 2 === 0 ? 52 : 98;
                    const done = t.status === 'studied' || t.status === 'revised';
                    return (
                      <g key={t._id}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r="12"
                          fill={done ? 'var(--accent)' : 'var(--opaque-dense)'}
                          stroke="var(--accent)"
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={cy + 4}
                          textAnchor="middle"
                          fontSize="10"
                          fill={done ? 'var(--accent-ink)' : 'var(--ink-strong)'}
                          className="mono"
                        >
                          {idx + 1}
                        </text>
                        <text
                          x={cx}
                          y={cy + 28}
                          textAnchor="middle"
                          fontSize="11"
                          fill="var(--ink-strong)"
                        >
                          {t.title.length > 22 ? `${t.title.slice(0, 20)}..` : t.title}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <ul className="sp-dep-tree" style={{ paddingLeft: '16px', borderLeft: 0 }}>
                {rootTopics.map((root) => (
                  <DependencyBranch key={root._id} topic={root} childrenMap={childrenMap} />
                ))}
              </ul>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="subtle-panel stack-2">
              <h3>Suggested prerequisites (requires confirmation)</h3>
              <p className="text-xs text-muted">
                Topics later in the same unit often depend on the preceding topic. Review and add if accurate.
              </p>
              <ul className="divider-list text-sm">
                {suggestions.slice(0, 6).map((s) => (
                  <li key={`${s.topicId}-${s.suggestedPrereqId}`} className="row-between">
                    <span>
                      <strong>{s.topicTitle}</strong> depends on <em>{s.suggestedPrereqTitle}</em>
                    </span>
                    <Button size="sm" onClick={() => handleAcceptSuggestion(s)}>
                      Confirm and add
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </GlassSurface>
      ) : units.length === 0 ? (
        <EmptyState
          title="No units yet"
          description="Add a unit above or paste/upload your syllabus to extract units and topics automatically."
          action={
            <Button variant="primary" onClick={() => setImportOpen(true)}>
              Import syllabus
            </Button>
          }
        />
      ) : (
        <div className="stack-4">
          {units.map((unit) => {
            const unitTopics = topics
              .filter((t) => t.unit === unit._id)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

            return (
              <section key={unit._id} className="sp-unit-block">
                <div className="sp-unit-header">
                  <div>
                    <h2 style={{ marginBottom: 0 }}>{unit.title}</h2>
                    <span className="text-xs text-muted mono">{unitTopics.length} topics</span>
                  </div>
                  <div className="row-wrap">
                    <Button size="sm" onClick={() => handleMarkUnitStudied(unit._id)}>
                      Mark unit studied
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setTopicModalUnitId(unit._id)}
                    >
                      Add topic
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget({ kind: 'unit', item: unit })}
                    >
                      Delete unit
                    </Button>
                  </div>
                </div>

                {unitTopics.length === 0 ? (
                  <div className="text-sm text-muted" style={{ padding: '16px' }}>
                    No topics in this unit yet.
                  </div>
                ) : (
                  <div>
                    {unitTopics.map((topic, idx) => {
                      const isChecked = selectedIds.includes(topic._id);
                      const prereqTitles = (topic.prerequisites || [])
                        .map((pid) => topicMap.get(pid)?.title)
                        .filter(Boolean);

                      return (
                        <div
                          key={topic._id}
                          className="sp-topic-row"
                          draggable
                          onDragStart={() => setDraggedTopicId(topic._id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnTopic(unit._id, topic._id)}
                        >
                          <div className="stack-1">
                            <div className="row">
                              <DotsSixVertical size={16} weight="regular" aria-hidden="true" className="text-muted shrink-0" />
                              <input
                                type="checkbox"
                                aria-label={`Select ${topic.title}`}
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedIds((prev) => [...prev, topic._id]);
                                  } else {
                                    setSelectedIds((prev) => prev.filter((x) => x !== topic._id));
                                  }
                                }}
                              />
                              <span className="font-medium">{topic.title}</span>
                            </div>
                            {prereqTitles.length > 0 && (
                              <div className="text-xs text-muted">
                                Requires: {prereqTitles.join(', ')}
                              </div>
                            )}
                          </div>

                          <Select
                            aria-label={`Status for ${topic.title}`}
                            value={topic.status}
                            onChange={(e) =>
                              handleTopicFieldChange(topic._id, { status: e.target.value })
                            }
                            options={STATUS_OPTIONS}
                          />

                          <Input
                            aria-label={`Hours for ${topic.title}`}
                            type="number"
                            min={0.25}
                            max={100}
                            step={0.5}
                            value={topic.estimatedHours}
                            onChange={(e) =>
                              handleTopicFieldChange(topic._id, {
                                estimatedHours: Number(e.target.value),
                              })
                            }
                            hint="hrs"
                          />

                          <Input
                            aria-label={`Weightage for ${topic.title}`}
                            type="number"
                            min={0}
                            max={1000}
                            value={topic.weightage}
                            onChange={(e) =>
                              handleTopicFieldChange(topic._id, {
                                weightage: Number(e.target.value),
                              })
                            }
                            hint="marks"
                          />

                          <Select
                            aria-label={`Confidence for ${topic.title}`}
                            value={topic.confidence}
                            onChange={(e) =>
                              handleTopicFieldChange(topic._id, {
                                confidence: Number(e.target.value),
                              })
                            }
                            options={[1, 2, 3, 4, 5].map((n) => ({
                              value: n,
                              label: `Conf ${n}/5`,
                            }))}
                          />

                          <Select
                            aria-label={`Importance for ${topic.title}`}
                            value={topic.importance}
                            onChange={(e) =>
                              handleTopicFieldChange(topic._id, { importance: e.target.value })
                            }
                            options={IMPORTANCE_OPTIONS}
                          />

                          <div className="row-wrap">
                            <Button
                              size="sm"
                              disabled={idx === 0}
                              onClick={() => handleReorderTopic(unit._id, topic._id, idx - 1)}
                            >
                              Up
                            </Button>
                            <Button
                              size="sm"
                              disabled={idx === unitTopics.length - 1}
                              onClick={() => handleReorderTopic(unit._id, topic._id, idx + 1)}
                            >
                              Down
                            </Button>
                            <Button size="sm" onClick={() => openPrereqModal(topic)}>
                              Prerequisites ({(topic.prerequisites || []).length})
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setDeleteTarget({ kind: 'topic', item: topic })}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(topicModalUnitId)}
        onClose={() => setTopicModalUnitId(null)}
        title="Add topic"
      >
        <form onSubmit={handleAddTopic} className="stack-4">
          <Input
            label="Topic title"
            value={newTopic.title}
            onChange={(e) => setNewTopic((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Chain Rule and Implicit Differentiation"
          />
          <div className="grid-2">
            <Input
              label="Estimated hours"
              type="number"
              min={0.25}
              max={100}
              step={0.5}
              value={newTopic.estimatedHours}
              onChange={(e) => setNewTopic((p) => ({ ...p, estimatedHours: e.target.value }))}
            />
            <Input
              label="Weightage (marks)"
              type="number"
              min={0}
              max={1000}
              value={newTopic.weightage}
              onChange={(e) => setNewTopic((p) => ({ ...p, weightage: e.target.value }))}
            />
          </div>
          <div className="grid-2">
            <Select
              label="Difficulty (1 to 5)"
              value={newTopic.difficulty}
              onChange={(e) => setNewTopic((p) => ({ ...p, difficulty: e.target.value }))}
              options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `Level ${n}` }))}
            />
            <Select
              label="Importance"
              value={newTopic.importance}
              onChange={(e) => setNewTopic((p) => ({ ...p, importance: e.target.value }))}
              options={IMPORTANCE_OPTIONS}
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setTopicModalUnitId(null)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Add topic
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(prereqTopic)}
        onClose={() => setPrereqTopic(null)}
        title={`Prerequisites for "${prereqTopic?.title || ''}"`}
      >
        <div className="stack-4">
          {prereqError && (
            <div className="subtle-panel text-sm text-danger" role="alert">
              {prereqError}
            </div>
          )}
          <Input
            label="Search topics"
            placeholder="Filter topics..."
            value={prereqSearch}
            onChange={(e) => setPrereqSearch(e.target.value)}
          />
          <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--border)', padding: '8px' }}>
            {topics
              .filter(
                (t) =>
                  t._id !== prereqTopic?._id &&
                  t.title.toLowerCase().includes(prereqSearch.trim().toLowerCase())
              )
              .map((candidate) => {
                const checked = prereqSelection.includes(candidate._id);
                return (
                  <label
                    key={candidate._id}
                    className="row text-sm"
                    style={{ padding: '6px 4px', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setPrereqSelection((prev) => [...prev, candidate._id]);
                        } else {
                          setPrereqSelection((prev) => prev.filter((id) => id !== candidate._id));
                        }
                      }}
                    />
                    <span>{candidate.title}</span>
                  </label>
                );
              })}
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setPrereqTopic(null)}>Cancel</Button>
            <Button variant="primary" loading={prereqSaving} onClick={handleSavePrereqs}>
              Save prerequisites
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Mark selected topics as studied"
      >
        <div className="stack-4">
          <p className="text-sm text-muted">
            Selected topics ({selectedIds.length}) will be excluded from the learning phase and
            scheduled into revision only.
          </p>
          <Select
            label="Confidence rating (1 to 5)"
            value={bulkConfidence}
            onChange={(e) => setBulkConfidence(Number(e.target.value))}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `Confidence ${n} / 5` }))}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setBulkModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleBulkMarkStudied}>
              Mark studied
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import syllabus"
        wide
      >
        <div className="stack-4">
          <form onSubmit={handleParseSyllabus} className="stack-4">
            <Textarea
              label="Paste syllabus outline"
              placeholder={'Unit 1: Foundations\n1. Limits and Continuity\n2. Derivatives'}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="sp-field">
              <label htmlFor="syllabus-file-input" className="sp-field__label">
                Or upload PDF, TXT, or DOCX (max 10 MB)
              </label>
              <input
                id="syllabus-file-input"
                type="file"
                accept=".pdf,.txt,.docx"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              />
            </div>
            <div>
              <Button type="submit" loading={parsing}>
                Parse into draft tree
              </Button>
            </div>
          </form>

          {draftUnits && (
            <div className="subtle-panel stack-3">
              <h3>Draft preview ({draftUnits.length} units)</h3>
              {draftUnits.map((du, uIdx) => (
                <div key={uIdx} className="surface-panel stack-2">
                  <Input
                    label={`Unit ${uIdx + 1} title`}
                    value={du.title}
                    onChange={(e) => {
                      const next = [...draftUnits];
                      next[uIdx] = { ...du, title: e.target.value };
                      setDraftUnits(next);
                    }}
                  />
                  <ul className="divider-list text-sm">
                    {du.topics.map((dt, tIdx) => (
                      <li key={tIdx} className="row-between">
                        <span>{dt.title}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const next = [...draftUnits];
                            next[uIdx] = {
                              ...du,
                              topics: du.topics.filter((_, idx) => idx !== tIdx),
                            };
                            setDraftUnits(next);
                          }}
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Button variant="primary" loading={confirmingImport} onClick={handleConfirmImport}>
                  Confirm and save syllabus
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ResetDialog isOpen={clearOpen} scope="syllabus" subject={subject} onClose={() => setClearOpen(false)} onDone={loadGraph} />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete ${deleteTarget?.kind || 'item'}`}
        message={`Delete "${deleteTarget?.item?.title}"?`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
