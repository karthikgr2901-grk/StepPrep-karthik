import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select } from '../../components';

/** mode "rename" edits only the title; mode "edit" edits tags and subject. */
export function EditItemDialog({ item, mode, subjects, onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');
  const [subject, setSubject] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) {
      setTitle(item.title || '');
      setTags((item.tags || []).join(', '));
      setSubject(item.subject?._id || item.subject || '');
    }
  }, [item]);

  if (!item) return null;
  const isNote = item.kind === 'note';

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === 'rename') {
        if (!title.trim()) return;
        await onSave(item, { title: title.trim() });
      } else {
        const payload = { tags: tags.split(',').map((t) => t.trim()).filter(Boolean) };
        if (subject || !isNote) payload.subject = subject || null;
        await onSave(item, payload);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={mode === 'rename' ? 'Rename' : 'Edit tags or subject'}>
      <form onSubmit={submit} className="stack-4">
        {mode === 'rename' ? (
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        ) : (
          <>
            <Input label="Tags (comma-separated)" value={tags} onChange={(e) => setTags(e.target.value)} />
            <Select
              label="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              options={[...(isNote ? [] : [{ value: '', label: 'No subject' }]), ...subjects.map((s) => ({ value: s._id, label: s.name }))]}
            />
          </>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
